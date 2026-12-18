"""Remove password recovery columns

Revision ID: e5a1c7d2b9f4
Revises: c31afe204a15
Create Date: 2026-12-19 00:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'e5a1c7d2b9f4'
down_revision: Union[str, Sequence[str], None] = 'c31afe204a15'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Forgot password was removed, so its stored codes are no longer needed."""
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_users_reset_digest'))
        batch_op.drop_column('reset_attempts')
        batch_op.drop_column('reset_expires')
        batch_op.drop_column('reset_digest')


def downgrade() -> None:
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.add_column(sa.Column('reset_digest', sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column('reset_expires', sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column('reset_attempts', sa.Integer(), server_default='0', nullable=False))
        batch_op.create_index(batch_op.f('ix_users_reset_digest'), ['reset_digest'], unique=True)
