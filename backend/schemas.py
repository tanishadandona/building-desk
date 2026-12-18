from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr

Status = Literal["open", "assigned", "in_progress", "done"]


class Login(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: SecretStr = Field(min_length=1, max_length=256)


class Refresh(BaseModel):
    refresh: SecretStr = Field(min_length=1, max_length=128)


class TicketCreate(BaseModel):
    photo: str | None = Field(default=None, max_length=4194304)
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=150)
    location: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=3000)


Category = Literal["Electrical", "Plumbing", "AC Maintenance", "Housekeeping", "Other"]
Priority = Literal["Low", "Medium", "High"]


class Review(BaseModel):
    model_config = ConfigDict(extra="forbid")
    category: Category
    priority: Priority


class TicketUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    assigned_to: int | None = Field(default=None, gt=0)
    status: Status | None = None


class TechnicianOut(BaseModel):
    name: str
    trade: str


class TicketOut(BaseModel):
    category: Category | None
    priority: Priority | None
    technician: TechnicianOut | None
    has_photo: bool
    photo_status: Literal["none", "pending", "ready", "failed"]
    id: int
    title: str
    location: str
    description: str
    assigned_to: int | None
    status: Status
    created_at: datetime
    updated_at: datetime


class Page(BaseModel):
    count: int
    results: list[TicketOut]


class Signup(Login):
    full_name: str | None = Field(default=None, max_length=100)
    unit: str | None = Field(default=None, max_length=40)
    model_config = ConfigDict(extra="forbid")
    username: str = Field(pattern=r"^[a-zA-Z0-9_.-]{3,80}$")
    email: EmailStr
    password: SecretStr = Field(min_length=12, max_length=256)


class ForgotPassword(BaseModel):
    email: EmailStr


class ResetPassword(BaseModel):
    email: EmailStr | None = None
    code: SecretStr = Field(min_length=6, max_length=32)
    new_password: SecretStr = Field(min_length=12, max_length=256)


class ChangePassword(BaseModel):
    current_password: SecretStr = Field(max_length=256)
    new_password: SecretStr = Field(min_length=12, max_length=256)
