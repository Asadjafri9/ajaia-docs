from collections.abc import Generator
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import sessionmaker

import app.database as app_database
import app.main as app_main


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Generator[TestClient, None, None]:
    """Provide an isolated TestClient backed by a fresh per-test SQLite database."""
    db_file = tmp_path / "test_ajaia.db"
    test_db_url = f"sqlite:///{db_file}"

    test_engine = app_database.build_engine(test_db_url)
    TestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)

    monkeypatch.setattr(app_database, "engine", test_engine)
    monkeypatch.setattr(app_database, "SessionLocal", TestSessionLocal)
    monkeypatch.setattr(app_main, "engine", test_engine)
    monkeypatch.setattr(app_main, "SessionLocal", TestSessionLocal)

    def override_get_db():
        db = TestSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app_main.app.dependency_overrides[app_database.get_db] = override_get_db

    with TestClient(app_main.app) as test_client:
        yield test_client

    app_main.app.dependency_overrides.clear()
    test_engine.dispose()
