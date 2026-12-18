from datetime import datetime, timezone

from sqlalchemy.orm import deferred, relationship
from sqlalchemy import Column, DateTime, ForeignKey, LargeBinary, Integer, String, UniqueConstraint

from database import Base


def now():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    username = Column(String(80), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    trade = Column(String(60))
    full_name = Column(String(100))
    unit = Column(String(40))
    email = Column(String(254), unique=True, index=True)
    version = Column(Integer, nullable=False, server_default="0")
    reset_digest = Column(String(64), unique=True, index=True)
    reset_expires = Column(Integer)
    reset_attempts = Column(Integer, nullable=False, server_default="0")
    role = Column(String(16), nullable=False)


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"
    digest = Column(String(64), primary_key=True)
    user_id = Column(ForeignKey("users.id"), nullable=False)
    expires = Column(Integer, nullable=False)


class Ticket(Base):
    __tablename__ = "tickets"
    __table_args__ = (UniqueConstraint("owner_id", "retry_key", name="unique_submission"),)
    id = Column(Integer, primary_key=True)
    owner_id = Column(ForeignKey("users.id"), nullable=False)
    retry_key = Column(String(36), nullable=False)
    photo = deferred(Column(LargeBinary))
    photo_status = Column(String(12), nullable=False, server_default="none")
    photo_digest = Column(String(64))

    @property
    def has_photo(self):
        return self.photo_status == "ready"

    title = Column(String(150), nullable=False)
    location = Column(String(100), nullable=False)
    description = Column(String(3000), nullable=False)
    status = Column(String(16), default="open", nullable=False, index=True)
    category = Column(String(32))
    priority = Column(String(10))
    assigned_to = Column(ForeignKey("users.id"))
    assignee = relationship(User, foreign_keys=[assigned_to], viewonly=True)

    @property
    def technician(self):
        if self.assignee and self.assignee.role == "technician":
            return {"name": self.assignee.full_name, "trade": self.assignee.trade}
        return None

    created_at = Column(DateTime(timezone=True), default=now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=now, onupdate=now, nullable=False)
