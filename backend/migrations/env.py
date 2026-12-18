from alembic import context

from database import Base, engine
import models  # Register all tables before comparing schema changes.

with engine.connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
