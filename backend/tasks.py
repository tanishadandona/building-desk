"""Celery worker for photo compression. Only ticket IDs pass through the queue."""
import os

from celery import Celery

from database import Session, engine

# A single free web container has no separate worker.
web_only = os.getenv("DESK_WEB_ONLY") == "1"
# Redis carries jobs when CELERY_BROKER_URL is set; otherwise the PostgreSQL database does.
broker = os.getenv("CELERY_BROKER_URL") or "sqla+" + engine.url.render_as_string(hide_password=False)
app = Celery("desk", broker=broker)
app.conf.update(task_ignore_result=True, accept_content=["json"])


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
