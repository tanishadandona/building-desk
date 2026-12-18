"""Optional category and priority reviewed by a manager."""
from alembic import op
import sqlalchemy as sa

revision = "c31afe204a15"
down_revision = "b02c21408591"


def upgrade():
    op.add_column("tickets", sa.Column("category", sa.String(32)))
    op.add_column("tickets", sa.Column("priority", sa.String(10)))


def downgrade():
    op.drop_column("tickets", "priority")
    op.drop_column("tickets", "category")
