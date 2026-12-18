import hashlib
import os
import secrets
import time

import jwt
import local_otp
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from database import get_db
from models import RefreshToken, User
from schemas import Login, Refresh, Signup, ForgotPassword, ResetPassword, ChangePassword
from tasks import welcome, recovery, web_only

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
passwords = PasswordHash.recommended()
dummy_hash = passwords.hash(secrets.token_urlsafe())
# Single-process development fallback. Set JWT_SECRET for stable tokens across workers.
secret = os.getenv("JWT_SECRET") or secrets.token_urlsafe(48)
if len(secret) < 32:
    raise ValueError("Use at least 32 random characters for JWT_SECRET")


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def issue_tokens(db, user_id):
    now = int(time.time())
    version = db.get(User, user_id).version
    access = jwt.encode({"version": version, "sub": str(user_id), "exp": now + 600, "jti": secrets.token_hex(16)},
                        secret, algorithm="HS256")
    refresh = secrets.token_urlsafe(48)
    db.add(RefreshToken(digest=digest(refresh), user_id=user_id, expires=now + 86400))
    db.commit()
    return {"access": access, "refresh": refresh}


def current_user(token: HTTPAuthorizationCredentials = Depends(HTTPBearer()),
                 db: Session = Depends(get_db)):
    try:
        claims = jwt.decode(token.credentials, secret, algorithms=["HS256"],
                            options={"require": ["exp", "sub"]})
        user = db.get(User, int(claims["sub"]))
    except (jwt.InvalidTokenError, ValueError):
        user = None
    if not user or claims.get("version", 0) != user.version or user.role not in ("facility", "tenant"):
        raise HTTPException(401, "Invalid or expired access token")
    return user


def facility(user: User = Depends(current_user)):
    if user.role != "facility":
        raise HTTPException(403, "Facility access required")
    return user


@router.post("/login/")
def login(body: Login, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.username == body.username))
    can_login = user is not None and user.role in ("tenant", "facility")
    valid = passwords.verify(body.password.get_secret_value(), user.password_hash if can_login else dummy_hash)
    if not can_login or not valid:
        raise HTTPException(401, "Invalid credentials")
    return issue_tokens(db, user.id)


@router.get("/me/")
def me(user: User = Depends(current_user)):
    return {"id": user.id, "username": user.username, "role": user.role, "email": user.email,
            "full_name": user.full_name, "unit": user.unit}


def consume_refresh(body, db):
    # One atomic delete prevents two requests from reusing the same token.
    statement = delete(RefreshToken).where(
        RefreshToken.digest == digest(body.refresh.get_secret_value()),
        RefreshToken.expires > int(time.time())
    ).returning(RefreshToken.user_id)
    user_id = db.scalar(statement)
    if not user_id:
        raise HTTPException(401, "Invalid or expired refresh token")
    return user_id


@router.post("/refresh/")
def refresh(body: Refresh, db: Session = Depends(get_db)):
    return issue_tokens(db, consume_refresh(body, db))


@router.post("/logout/", status_code=204)
def logout(body: Refresh, db: Session = Depends(get_db)):
    consume_refresh(body, db)
    db.commit()


@router.post("/signup/", status_code=201)
def signup(body: Signup, db: Session = Depends(get_db)):
    user = User(username=body.username, email=body.email.lower(), role="tenant",
                full_name=(body.full_name or "").strip() or None,
                unit=(body.unit or "").strip() or None,
                password_hash=passwords.hash(body.password.get_secret_value()))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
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
    if local_otp.enabled():
        if user:
            local_otp.issue(db, user)
        return {"delivery": "terminal"}
    if user:
        recovery.delay(user.id, user.version)
    return {"delivery": "email"}


def replace_password(db, user, password):
    user.password_hash = passwords.hash(password)
    user.version += 1
    user.reset_digest = None
    user.reset_expires = None
    user.reset_attempts = 0
    db.execute(delete(RefreshToken).where(RefreshToken.user_id == user.id))
    db.commit()


@router.post("/reset-password/", status_code=204)
def reset(body: ResetPassword, db: Session = Depends(get_db)):
    code = body.code.get_secret_value()
    if local_otp.enabled():
        if not body.email or len(code) != 6 or not code.isascii() or not code.isdigit():
            raise HTTPException(400, "Enter your six-digit OTP.")
        user = local_otp.consume(db, body.email, code)
        replace_password(db, user, body.new_password.get_secret_value())
        return
    if len(code) != 32:
        raise HTTPException(400, "Invalid or expired code.")
    # Atomically consume a live code so concurrent retries cannot both succeed.
    statement = update(User).where(
        User.reset_digest == digest(body.code.get_secret_value()),
        User.reset_expires > int(time.time())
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
