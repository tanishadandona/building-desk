"""Track photo processing while preserving existing JPEGs."""
from alembic import op
import sqlalchemy as sa

revision = "aa0318bc8301"
down_revision = "d83af0ede8c2"


def upgrade():
    op.add_column("tickets", sa.Column("photo_status", sa.String(12), nullable=False, server_default="none"))
    op.execute("UPDATE tickets SET photo_status = 'ready' WHERE photo_digest IS NOT NULL")


def downgrade():
    if op.get_bind().scalar(sa.text("SELECT count(*) FROM tickets WHERE photo_status IN ('pending','failed')")):
        raise RuntimeError("Resolve unfinished photos before downgrading")
    op.drop_column("tickets", "photo_status")
