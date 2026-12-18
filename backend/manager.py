"""Manage local facility accounts from a private terminal."""
import re
import sys
from getpass import getpass
from pathlib import Path

from sqlalchemy import select

from auth import passwords, replace_password
from sqlalchemy.exc import IntegrityError
from database import Session, engine
from models import User


def set_password(db, username, password, confirmation, *, create=False):
    if not re.fullmatch(r"[a-zA-Z0-9_.-]{3,80}", username):
        raise ValueError("Use 3-80 letters, digits, dots, underscores or hyphens.")
    if password != confirmation or not 12 <= len(password) <= 256 or not password.strip():
        raise ValueError("Enter the same password twice, using 12 to 256 characters.")
    user = db.scalar(select(User).where(User.username == username))
    if create:
        if user or username in ("tenant1", "tenant2"):
            raise ValueError("Username unavailable. Choose another.")
        db.add(User(username=username, role="facility", password_hash=passwords.hash(password)))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise ValueError("Username unavailable. Choose another.") from None
        return
    if not user:
        raise ValueError("No such manager. Use python manager.py create.")
    if user.role != "facility":
        raise ValueError("This account is not a manager.")
    replace_password(db, user, password)


if __name__ == "__main__":
    local = Path(__file__).with_name("desk.sqlite3")
    if engine.dialect.name != "sqlite" or Path(engine.url.database).resolve() != local.resolve():
        sys.exit("This command only works with the local desk.sqlite3 database.")
    if not sys.stdin.isatty():
        sys.exit("Use an interactive terminal.")
    if sys.argv[1:] not in (["create"], ["reset"]):
        sys.exit("Run python manager.py create or python manager.py reset")
    create = sys.argv[1] == "create"
    name = input("Manager username: ").strip()
    try:
        with Session() as db:
            set_password(db, name, getpass("New password: "), getpass("Confirm password: "),
                         create=create)
    except ValueError as error:
        sys.exit(str(error))
    print(f"Sign in to the web portal as {name}.")
