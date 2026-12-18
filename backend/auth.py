"""Sign-in, tokens, sign-up and password management.

How signing in works:
  1. /login/   checks the username and password and returns two tokens:
               - access token  (10 minutes): sent with every request
               - refresh token (1 day):      used to get new tokens
  2. /refresh/ swaps an old refresh token for a new pair (each one works once).
  3. /logout/  deletes the refresh token.

Endpoints in this file (all start with /api/auth):
  POST /login/            sign in
  GET  /me/               who am I?
  POST /refresh/          new tokens
  POST /logout/           sign out
  POST /signup/           create a tenant account
  POST /forgot-password/  email a reset code
  POST /reset-password/   set a new password with that code
  POST /change-password/  change password while signed in

Changing the password signs the user out on every device.
"""
import hashlib
import os
import secrets
import time

import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from database import get_db
from models import RefreshToken, User
from schemas import ChangePassword, ForgotPassword, Login, Refresh, ResetPassword, Signup
from tasks import recovery, web_only, welcome

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

ACCESS_SECONDS = 10 * 60          # access tokens last 10 minutes
REFRESH_SECONDS = 24 * 60 * 60    # refresh tokens last 1 day
LOGIN_ROLES = ("tenant", "facility")  # technicians cannot sign in

passwords = PasswordHash.recommended()  # Argon2
# Checked when the username does not exist, so every failed login takes the same time.
dummy_hash = passwords.hash(secrets.token_urlsafe())

# Without JWT_SECRET a random key is used, so tokens stop working after a restart.
secret = os.getenv("JWT_SECRET") or secrets.token_urlsafe(48)
if len(secret) < 32:
    raise ValueError("Use at least 32 random characters for JWT_SECRET")


# ---------- Helpers ----------

def digest(token):
    """Tokens and codes are stored only as SHA-256 hashes."""
    return hashlib.sha256(token.encode()).hexdigest()


def issue_tokens(db, user_id):
    now = int(time.time())
    claims = {
        "sub": str(user_id),
        "version": db.get(User, user_id).version,  # changes when the password changes
        "exp": now + ACCESS_SECONDS,
        "jti": secrets.token_hex(16),
    }
    access = jwt.encode(claims, secret, algorithm="HS256")
    refresh = secrets.token_urlsafe(48)
    db.add(RefreshToken(digest=digest(refresh), user_id=user_id, expires=now + REFRESH_SECONDS))
    db.commit()
    return {"access": access, "refresh": refresh}


def consume_refresh(body, db):
    """Delete a live refresh token and return its user. One atomic statement, so a
    token cannot be used twice, even by two requests at the same moment."""
    statement = delete(RefreshToken).where(
        RefreshToken.digest == digest(body.refresh.get_secret_value()),
        RefreshToken.expires > int(time.time()),
    ).returning(RefreshToken.user_id)
    user_id = db.scalar(statement)
    if not user_id:
        raise HTTPException(401, "Invalid or expired refresh token")
    return user_id


def replace_password(db, user, password):
    """Set a new password and sign the user out everywhere."""
    user.password_hash = passwords.hash(password)
    user.version += 1  # existing access tokens stop working
    user.reset_digest = None
    user.reset_expires = None
    user.reset_attempts = 0
    db.execute(delete(RefreshToken).where(RefreshToken.user_id == user.id))
    db.commit()


# ---------- Dependencies used by protected routes ----------

def current_user(token: HTTPAuthorizationCredentials = Depends(HTTPBearer()),
                 db: Session = Depends(get_db)):
    try:
        claims = jwt.decode(token.credentials, secret, algorithms=["HS256"],
                            options={"require": ["exp", "sub"]})
        user = db.get(User, int(claims["sub"]))
    except (jwt.InvalidTokenError, ValueError):
        raise HTTPException(401, "Invalid or expired access token")
    if not user or user.role not in LOGIN_ROLES or claims.get("version", 0) != user.version:
        raise HTTPException(401, "Invalid or expired access token")
    return user


def facility(user: User = Depends(current_user)):
    if user.role != "facility":
        raise HTTPException(403, "Facility access required")
    return user


# ---------- Sign in and sessions ----------

@router.post("/login/")
def login(body: Login, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.username == body.username))
    can_login = user is not None and user.role in LOGIN_ROLES
    stored_hash = user.password_hash if can_login else dummy_hash
    if not passwords.verify(body.password.get_secret_value(), stored_hash) or not can_login:
        raise HTTPException(401, "Invalid credentials")
    return issue_tokens(db, user.id)


@router.get("/me/")
def me(user: User = Depends(current_user)):
    return {"id": user.id, "username": user.username, "role": user.role, "email": user.email,
            "full_name": user.full_name, "unit": user.unit}


@router.post("/refresh/")
def refresh(body: Refresh, db: Session = Depends(get_db)):
    return issue_tokens(db, consume_refresh(body, db))


@router.post("/logout/", status_code=204)
def logout(body: Refresh, db: Session = Depends(get_db)):
    consume_refresh(body, db)
    db.commit()


# ---------- Accounts and passwords ----------

@router.post("/signup/", status_code=201)
def signup(body: Signup, db: Session = Depends(get_db)):
    user = User(
        username=body.username,
        email=body.email.lower(),
        role="tenant",  # sign-up can never create a manager
        full_name=(body.full_name or "").strip() or None,
        unit=(body.unit or "").strip() or None,
        password_hash=passwords.hash(body.password.get_secret_value()),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # the database enforces unique usernames and emails
        db.rollback()
        raise HTTPException(409, "Username or email unavailable.")
    if not web_only:
        welcome.delay(user.id)
    return {"username": user.username}


@router.post("/forgot-password/", status_code=202)
def forgot(body: ForgotPassword, db: Session = Depends(get_db)):
    if web_only:
        raise HTTPException(503, "Email recovery is unavailable on this demo.")
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user:
        recovery.delay(user.id, user.version)
    # Same reply whether or not the email exists, so accounts cannot be discovered.
    return {"delivery": "email"}


@router.post("/reset-password/", status_code=204)
def reset(body: ResetPassword, db: Session = Depends(get_db)):
    code = body.code.get_secret_value()
    if len(code) != 32:
        raise HTTPException(400, "Invalid or expired code.")
    # Use up the code in one atomic statement, so it works only once.
    statement = update(User).where(
        User.reset_digest == digest(code),
        User.reset_expires > int(time.time()),
    ).values(reset_digest=None).returning(User.id)
    user_id = db.scalar(statement)
    if not user_id:
        raise HTTPException(400, "Invalid or expired code.")
    replace_password(db, db.get(User, user_id), body.new_password.get_secret_value())


@router.post("/change-password/", status_code=204)
def change(body: ChangePassword, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not passwords.verify(body.current_password.get_secret_value(), user.password_hash):
        raise HTTPException(400, "Incorrect current password.")
    replace_password(db, user, body.new_password.get_secret_value())
