import os
from pathlib import Path

from sqlalchemy import URL, create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker


class Base(DeclarativeBase):
    pass


url = URL.create("sqlite", database=str(Path(__file__).with_name("desk.sqlite3")))
if os.getenv("PGHOST"):
    url = URL.create("postgresql+psycopg", username=os.getenv("PGUSER", "desk"),
                     password=os.getenv("PGPASSWORD"), host=os.environ["PGHOST"],
                     port=int(os.getenv("PGPORT", "5432")), database=os.getenv("PGDATABASE", "desk"))

# Render supplies a PostgreSQL URL without an explicit Python driver.
database_url = os.getenv("DATABASE_URL", "")
if database_url.startswith(("postgres://", "postgresql://")):
    database_url = "postgresql+psycopg://" + database_url.split("://", 1)[1]
engine = create_engine(database_url or url, pool_pre_ping=True)
Session = sessionmaker(engine, expire_on_commit=False)


def get_db():
    with Session() as db:
        yield db
