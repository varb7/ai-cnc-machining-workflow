import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import files
from app.db import Base, get_db
from app.main import app


@pytest.fixture
def db():
    """A fresh in-memory database per test; the real shopplan.db is never touched."""
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    Base.metadata.create_all(engine)
    with sessionmaker(engine)() as session:
        yield session


@pytest.fixture
def client(db):
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def store(tmp_path, monkeypatch):
    """A file store in a scratch folder; the real backend/files is never touched."""
    monkeypatch.setattr(files, "FILES_DIR", tmp_path / "files")
    return tmp_path / "files"
