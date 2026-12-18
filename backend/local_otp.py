"""Opt-in terminal recovery for the local, single-process development server."""
import hashlib
import hmac
import os
import secrets
import sys
import time
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy import update

from models import User

_key = secrets.token_bytes(32)


def enabled():
    return (Path(__file__).with_name(".env.local-otp").is_file()
            and sys.stdout.isatty() and not os.getenv("RENDER")
            and not os.getenv("DATABASE_URL") and not os.getenv("PGHOST"))


def fingerprint(user_id, code):
    return hmac.new(_key, f"{user_id}:{code}".encode(), hashlib.sha256).hexdigest()


def issue(db, user):
    code = f"{secrets.randbelow(1000000):06d}"
    user.reset_digest = fingerprint(user.id, code)
    user.reset_expires = int(time.time()) + 900
    user.reset_attempts = 5
    db.commit()
    print(f"\n[LOCAL ONLY] Building Desk reset OTP: {code} (15 minutes)\n", flush=True)


def consume(db, email, code):
    # Reserve one attempt atomically before checking the code.
    statement = update(User).where(
        User.email == email.lower(),
        User.reset_expires > int(time.time()),
        User.reset_attempts > 0,
    ).values(reset_attempts=User.reset_attempts - 1).returning(User.id, User.reset_digest)
    row = db.execute(statement).first()
    if not row or not hmac.compare_digest(row.reset_digest, fingerprint(row.id, code)):
        db.commit()
        raise HTTPException(400, "Invalid or expired OTP. Request a new code after five attempts.")
    return db.get(User, row.id)
