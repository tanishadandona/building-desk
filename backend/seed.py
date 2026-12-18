import os
import secrets

from sqlalchemy import select

from auth import passwords
from database import Session
from models import User


def seed(db):
    for role, prefix in [("tenant", "tenant"), ("facility", "manager")]:
        for number in (1, 2):
            name = prefix + str(number)
            if db.scalar(select(User).where(User.username == name)):
                continue
            configured = os.getenv(name.upper() + "_PASSWORD")
            password = configured or secrets.token_urlsafe(15)
            db.add(User(username=name, role=role, password_hash=passwords.hash(password)))
            db.commit()
            if not configured and not os.getenv("RENDER"):
                print(name, password)


if __name__ == "__main__":
    with Session() as db:
        seed(db)
