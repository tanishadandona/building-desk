import os

from sqlalchemy import URL, create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker


class Base(DeclarativeBase):
    pass


# PostgreSQL only. Render sets DATABASE_URL; local runs set the PG* variables
# (see backend/.env.example).
database_url = os.getenv("DATABASE_URL", "")
if database_url:
    if not database_url.startswith(("postgres://", "postgresql://", "postgresql+psycopg://")):
        raise RuntimeError("DATABASE_URL must be a PostgreSQL URL.")
    # Render supplies a PostgreSQL URL without an explicit Python driver.
    url = "postgresql+psycopg://" + database_url.split("://", 1)[1]
elif os.getenv("PGHOST"):
    url = URL.create("postgresql+psycopg", username=os.getenv("PGUSER", "desk"),
                     password=os.getenv("PGPASSWORD"), host=os.environ["PGHOST"],
                     port=int(os.getenv("PGPORT", "5432")), database=os.getenv("PGDATABASE", "desk"))
else:
    raise RuntimeError("No database configured. Set DATABASE_URL or PGHOST "
                       "(run: set -a; source ../.env; source .env.example; set +a).")

engine = create_engine(url, pool_pre_ping=True)


def is_local():
    """True only for a PostgreSQL server on this computer, never on Render."""
    return (not os.getenv("RENDER") and not os.getenv("DATABASE_URL")
            and engine.url.host in ("127.0.0.1", "localhost"))
Session = sessionmaker(engine, expire_on_commit=False)


def get_db():
    with Session() as db:
        yield db
