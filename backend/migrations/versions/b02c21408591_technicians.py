"""Add non-login technician records for maintenance assignments."""
from alembic import op
import sqlalchemy as sa

revision = "b02c21408591"
down_revision = "aa0318bc8301"


def upgrade():
    op.add_column("users", sa.Column("trade", sa.String(60)))
    # Public usernames cannot contain @. These records have no password.
    for name, trade in [("Rahul", "Electrician"), ("Amit", "Plumber"), ("Rohit", "AC Technician")]:
        op.execute(sa.text(
            "INSERT INTO users (username, full_name, role, trade, password_hash) "
            "VALUES (:username, :name, 'technician', :trade, '!')"
        ).bindparams(username="@tech-" + name.lower(), name=name, trade=trade))


def downgrade():
    if op.get_bind().scalar(sa.text(
        "SELECT count(*) FROM tickets JOIN users ON tickets.assigned_to = users.id "
        "WHERE users.role = 'technician'"
    )):
        raise RuntimeError("Technicians are assigned to tickets. Preserve these records.")
    op.execute("DELETE FROM users WHERE role='technician' AND username IN ('@tech-rahul','@tech-amit','@tech-rohit')")
    op.drop_column("users", "trade")
