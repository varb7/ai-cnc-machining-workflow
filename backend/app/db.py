from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# SQLite file next to the backend folder; PostgreSQL later (PLANNING.md decision log)
DB_URL = f"sqlite:///{Path(__file__).resolve().parent.parent / 'shopplan.db'}"
engine = create_engine(DB_URL)
SessionLocal = sessionmaker(engine)


class Base(DeclarativeBase):
    pass


def get_db():
    with SessionLocal() as db:
        yield db
