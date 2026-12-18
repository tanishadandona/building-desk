"""Local Celery worker. Only IDs and account versions pass through the broker."""
import hashlib
import os
import secrets
import smtplib
import ssl
import time
from email.message import EmailMessage
from pathlib import Path

from celery import Celery

from database import Session, engine
from models import User

# A single free web container has no separate worker.
web_only = os.getenv("DESK_WEB_ONLY") == "1"
root = Path(__file__).parent
# Redis carries jobs when CELERY_BROKER_URL is set; otherwise the PostgreSQL database does.
broker = os.getenv("CELERY_BROKER_URL") or "sqla+" + engine.url.render_as_string(hide_password=False)
app = Celery("desk", broker=broker)
app.conf.update(task_ignore_result=True, accept_content=["json"])


def deliver(email, subject, body):
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = os.getenv("MAIL_FROM", "desk@localhost")
    message["To"] = email
    message.set_content(body)
    if os.getenv("SMTP_HOST"):
        with smtplib.SMTP_SSL(os.environ["SMTP_HOST"], 465, timeout=10,
                              context=ssl.create_default_context()) as server:
            server.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
            server.send_message(message)
    else:
        inbox = root / ".mail"
        inbox.mkdir(mode=0o700, exist_ok=True)
        preview = inbox / f"{time.time_ns()}.eml"
        preview.touch(mode=0o600, exist_ok=False)
        preview.write_bytes(message.as_bytes())


@app.task
def welcome(user_id):
    with Session() as db:
        user = db.get(User, user_id)
        if user and user.email:
            deliver(user.email, "Welcome to Building Desk",
                    "Sign in to Building Desk to report a maintenance problem and follow its progress.")


@app.task
def recovery(user_id, version):
    with Session() as db:
        user = db.get(User, user_id, with_for_update=True)
        now = int(time.time())
        if not user or not user.email or user.version != version:
            return
        if user.reset_expires and user.reset_expires > now + 840:
            return
        code = secrets.token_hex(16)
        user.reset_digest = hashlib.sha256(code.encode()).hexdigest()
        user.reset_expires = now + 900
        user.reset_attempts = 0
        email = user.email
        db.commit()
    deliver(email, "Reset your Building Desk password",
            f"Paste this code into Forgot password within 15 minutes:\n\n{code}\n\n"
            "If you did not request a reset, ignore this email.")


@app.task(name="tasks.process_photo")
def process_photo(ticket_id):
    from sqlalchemy import update
    from models import Ticket
    from photos import compress_photo

    with Session() as db:
        ticket = db.get(Ticket, ticket_id)
        if not ticket or ticket.photo_status != "pending":
            return
        raw = ticket.photo
    try:
        jpeg = compress_photo(raw)
    except (OSError, ValueError, SyntaxError):
        jpeg = None

    with Session() as db:
        db.execute(
            update(Ticket)
            .where(Ticket.id == ticket_id, Ticket.photo_status == "pending")
            .values(photo=jpeg, photo_status="ready" if jpeg else "failed")
        )
        db.commit()


if __name__ == "__main__":
    # Repair jobs missed during a broker outage or worker crash.
    from sqlalchemy import select
    from models import Ticket

    with Session() as db:
        ids = db.scalars(select(Ticket.id).where(Ticket.photo_status == "pending")).all()
    for ticket_id in ids:
        process_photo.delay(ticket_id)
