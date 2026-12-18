import base64
import hashlib
import logging
import tasks
from photos import compress_photo, validate_photo
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

import cache
from auth import current_user, facility
from database import get_db
from models import Ticket, User
from suggestions import suggest
from schemas import Review, Page, Status, TicketCreate, TicketOut, TicketUpdate

router = APIRouter(prefix="/api", tags=["Maintenance"])


def visible_tickets(user):
    query = select(Ticket).options(
        joinedload(Ticket.assignee).load_only(User.role, User.full_name, User.trade)
    )
    if user.role == "tenant":
        query = query.where(Ticket.owner_id == user.id)
    return query


@router.get("/tickets/", response_model=Page)
def list_tickets(status: Status | None = None, page: int = Query(1, ge=1, le=1000000),
                 user: User = Depends(current_user), db: Session = Depends(get_db)):
    query = visible_tickets(user)
    if status:
        query = query.where(Ticket.status == status)
    count = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(query.order_by(Ticket.id.desc()).offset((page - 1) * 20).limit(20))
    return {"count": count, "results": rows.all()}


@router.post("/tickets/", response_model=TicketOut, status_code=201)
def create_ticket(body: TicketCreate, response: Response, idempotency_key: UUID = Header(),
                  user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.role != "tenant":
        raise HTTPException(403, "Only tenants can submit requests")
    key = str(idempotency_key)
    fields = body.model_dump()
    encoded = fields.pop("photo")
    photo = validate_photo(encoded) if encoded is not None else None
    fields["photo_digest"] = hashlib.sha256(photo).hexdigest() if photo else None
    photo_status = "pending" if photo else "none"
    if photo and tasks.web_only:
        photo = compress_photo(photo)
        photo_status = "ready"
    ticket = Ticket(owner_id=user.id, retry_key=key, photo=photo,
                    photo_status=photo_status, **fields)
    db.add(ticket)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        ticket = db.scalar(select(Ticket).where(Ticket.owner_id == user.id, Ticket.retry_key == key))
        if ticket is None:
            raise
        if any(getattr(ticket, name) != value for name, value in fields.items()):
            raise HTTPException(409, "Retry key already used for different data")
        response.status_code = 200
        return ticket
    if photo_status == "pending":
        try:
            tasks.process_photo.delay(ticket.id)
        except Exception:
            # The ticket is committed. Recover pending jobs with python -m tasks.
            logging.error("Photo queue unavailable for ticket %s", ticket.id)
    cache.invalidate(user.id)
    return ticket


@router.get("/tickets/summary/")
def summary(user: User = Depends(current_user), db: Session = Depends(get_db)):
    def count_open():
        return db.scalar(select(func.count(Ticket.id)).where(
            Ticket.owner_id == user.id, Ticket.status == "open"))
    return {"open": cache.open_count(user.id, count_open)}


@router.get("/tickets/{ticket_id}/", response_model=TicketOut)
def get_ticket(ticket_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    ticket = db.scalar(visible_tickets(user).where(Ticket.id == ticket_id))
    if not ticket:
        raise HTTPException(404, "Ticket not found")
    return ticket


@router.post("/tickets/{ticket_id}/suggest/", response_model=Review)
def suggest_review(ticket_id: int, user: User = Depends(facility), db: Session = Depends(get_db)):
    ticket = db.get(Ticket, ticket_id)
    if not ticket:
        raise HTTPException(404, "Ticket not found")
    if ticket.status == "done" or ticket.category:
        raise HTTPException(409, "This request is already reviewed or resolved.")
    title, description = ticket.title, ticket.description
    db.close()  # Release the database connection while waiting for Gemini.
    return suggest(title, description)


@router.put("/tickets/{ticket_id}/review/", response_model=Review)
def save_review(ticket_id: int, body: Review, user: User = Depends(facility),
                db: Session = Depends(get_db)):
    ticket = db.get(Ticket, ticket_id, with_for_update=True)
    if not ticket:
        raise HTTPException(404, "Ticket not found")
    if ticket.status == "done":
        raise HTTPException(409, "Completed tickets are closed")
    ticket.category = body.category
    ticket.priority = body.priority
    db.commit()
    return body


@router.get("/staff/")
def staff(user: User = Depends(facility), db: Session = Depends(get_db)):
    members = db.scalars(select(User).where(User.role == "technician").order_by(User.full_name))
    return [{"id": member.id, "name": member.full_name, "trade": member.trade} for member in members]


@router.patch("/tickets/{ticket_id}/", response_model=TicketOut)
def update_ticket(ticket_id: int, body: TicketUpdate, user: User = Depends(facility),
                  db: Session = Depends(get_db)):
    ticket = db.get(Ticket, ticket_id, with_for_update=True)
    if not ticket:
        raise HTTPException(404, "Ticket not found")
    if ticket.status == "done":
        raise HTTPException(409, "Completed tickets are closed")
    if not body.model_fields_set or None in body.model_dump(exclude_unset=True).values():
        raise HTTPException(422, "Provide an assignee or a status")
    if body.assigned_to:
        member = db.get(User, body.assigned_to)
        if not member or member.role != "technician":
            raise HTTPException(422, "Choose a technician")
        ticket.assigned_to = member.id

    if ticket.status == "open":
        if not ticket.assigned_to or body.status not in (None, "assigned"):
            raise HTTPException(422, "Assign the ticket first")
        ticket.status = "assigned"
    elif body.status:
        next_step = {"assigned": "in_progress", "in_progress": "done"}
        if body.status != next_step[ticket.status]:
            raise HTTPException(422, "Expected " + next_step[ticket.status])
        ticket.status = body.status
    db.commit()
    cache.invalidate(ticket.owner_id)
    return ticket


@router.get("/tickets/{ticket_id}/photo/")
def ticket_photo(ticket_id: int, response: Response, user: User = Depends(current_user),
                 db: Session = Depends(get_db)):
    ticket = db.scalar(visible_tickets(user).where(Ticket.id == ticket_id))
    if not ticket or not ticket.has_photo:
        raise HTTPException(404, "Photo not found")
    response.headers["Cache-Control"] = "private, no-store"
    return {"uri": "data:image/jpeg;base64," + base64.b64encode(ticket.photo).decode()}
