import os
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from redis.exceptions import ConnectionError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

import cache
from auth import passwords
from database import Base, engine as app_engine, get_db
from main import app
from models import User

url = "/api/tickets/"
payload = {"title": "Leak", "location": "Lobby"}
hashed = passwords.hash("testing")


@pytest.fixture
def client(monkeypatch):
    # A separate PostgreSQL database; every test is rolled back afterwards.
    test_url = os.getenv("TEST_DATABASE_URL") or app_engine.url.set(database="desk_test")
    engine = create_engine(test_url)
    connection = engine.connect()
    transaction = connection.begin()
    Base.metadata.create_all(connection)
    db = Session(connection, join_transaction_mode="create_savepoint", expire_on_commit=False)
    for name in ["sam", "jay", "manager"]:
        role = "facility" if name == "manager" else "tenant"
        db.add(User(username=name, role=role, password_hash=hashed))
    db.add(User(username="@tech-rahul", full_name="Rahul", trade="Electrician",
                role="technician", password_hash="!"))
    db.commit()
    app.dependency_overrides[get_db] = lambda: db
    monkeypatch.setattr(cache, "client", None)
    try:
        with TestClient(app) as api:
            yield api
    finally:
        app.dependency_overrides.clear()
        db.close()
        transaction.rollback()
        connection.close()
        engine.dispose()


def login(client, name="sam"):
    tokens = client.post("/api/auth/login/", json={"username": name, "password": "testing"}).json()
    client.headers["Authorization"] = "Bearer " + tokens["access"]
    return tokens


def submit(client, **changes):
    return client.post(url, json=payload | changes, headers={"Idempotency-Key": str(uuid4())})


def test_auth(client):
    assert client.get(url).status_code == 401
    assert client.post("/api/auth/login/", json={"username": "sam", "password": "bad"}).status_code == 401
    old = {"refresh": login(client)["refresh"]}
    assert client.get("/api/auth/me/").json()["role"] == "tenant"
    new = client.post("/api/auth/refresh/", json=old).json()
    assert client.post("/api/auth/refresh/", json=old).status_code == 401
    token = {"refresh": new["refresh"]}
    assert client.post("/api/auth/logout/", json=token).status_code == 204
    assert client.post("/api/auth/refresh/", json=token).status_code == 401


def test_retry(client):
    login(client)
    client.headers["Idempotency-Key"] = str(uuid4())
    first = client.post(url, json=payload)
    assert first.status_code == 201
    retry = client.post(url, json=payload)
    assert retry.status_code == 200 and retry.json()["id"] == first.json()["id"]
    assert client.post(url, json=payload | {"title": "Changed"}).status_code == 409
    login(client, "jay")
    assert client.post(url, json=payload).status_code == 201


def test_access(client):
    login(client)
    detail = url + str(submit(client).json()["id"]) + "/"
    assert client.patch(detail, json={"status": "done"}).status_code == 403
    assert client.get("/api/staff/").status_code == 403
    login(client, "jay")
    assert client.get(detail).status_code == 404
    assert client.get(url).json()["count"] == 0


def test_validation(client):
    login(client)
    assert client.post(url, json=payload).status_code == 422
    for change in [{"owner_id": 2}, {"title": " "}, {"status": "done"}]:
        assert submit(client, **change).status_code == 422


def test_progress(client):
    login(client)
    tenant = client.get("/api/auth/me/").json()["id"]
    detail = url + str(submit(client).json()["id"]) + "/"
    assert client.get(url + "summary/").json()["open"] == 1
    login(client, "manager")
    assert submit(client).status_code == 403
    assert client.get(url + "?status=open").json()["count"] == 1
    manager = client.get("/api/auth/me/").json()["id"]
    team = client.get("/api/staff/").json()
    technician = team[0]["id"]
    assert team == [{"id": technician, "name": "Rahul", "trade": "Electrician"}]
    assert client.post("/api/auth/login/", json={"username": "@tech-rahul", "password": "testing"}).status_code == 401
    for bad in [{"assigned_to": manager}, {"assigned_to": tenant}, {"status": "done"}, {}, {"title": "x"}]:
        assert client.patch(detail, json=bad).status_code == 422
    assert client.patch(detail, json={"assigned_to": technician}).json()["status"] == "assigned"
    for step in ["in_progress", "done"]:
        assert client.patch(detail, json={"status": step}).status_code == 200
    login(client)
    assert client.get(detail).json()["status"] == "done"
    expected = {"name": "Rahul", "trade": "Electrician"}
    assert client.get(detail).json()["technician"] == expected
    assert client.get(url + "?status=done").json()["results"][0]["technician"] == expected
    assert client.get(url + "summary/").json()["open"] == 0


def test_cache(client, monkeypatch):
    login(client)
    redis = Mock()
    monkeypatch.setattr(cache, "client", redis)
    redis.get.return_value = b"0"
    assert client.get(url + "summary/").json()["open"] == 0
    submit(client)
    redis.delete.assert_called_once()
    redis.get.side_effect = ConnectionError()
    assert client.get(url + "summary/").json()["open"] == 1


@pytest.mark.parametrize("image_format", ["JPEG", "PNG"])
def test_resolved_and_photo_privacy(client, image_format, monkeypatch):
    from contextlib import nullcontext
    import tasks
    db = app.dependency_overrides[get_db]()
    monkeypatch.setattr(tasks, 'Session', lambda: nullcontext(db))
    queued = Mock()
    monkeypatch.setattr(tasks.process_photo, 'delay', queued)
    from base64 import b64encode
    from io import BytesIO
    from PIL import Image

    login(client)
    buf = BytesIO()
    Image.new("RGB", (1600, 1200)).save(buf, image_format)
    assert submit(client, photo="not a photo").status_code == 400
    result = submit(client, photo=b64encode(buf.getvalue()).decode())
    assert result.status_code == 201
    ticket = result.json()
    assert ticket["photo_status"] == "pending" and not ticket["has_photo"]
    assert "photo" not in ticket
    detail = url + str(ticket["id"]) + "/"
    queued.assert_called_once_with(ticket["id"])
    assert client.get(detail + "photo/").status_code == 404
    tasks.process_photo.run(ticket["id"])
    tasks.process_photo.run(ticket["id"])
    db.expire_all()
    assert client.get(detail).json()["photo_status"] == "ready"
    login(client, "manager")
    assert client.get(detail + "photo/").status_code == 200
    staff = client.get("/api/staff/").json()[0]["id"]
    for body in [{"assigned_to": staff}, {"status":"in_progress"}, {"status":"done"}]:
        assert client.patch(detail, json=body).status_code == 200
    login(client, "jay")
    assert client.get(url + "?status=done").json() == {"count":0, "results":[]}
    assert client.get(url).json()["count"] == 0
    assert client.get(detail).status_code == 404
    assert client.get(detail + "photo/").status_code == 404
    login(client)
    assert client.get(url + "?status=done").json()["count"] == 1
    assert client.get(detail + "photo/").status_code == 200


def test_onboarding_and_passwords(client, monkeypatch):
    monkeypatch.setattr("local_otp.enabled", lambda: False)
    import tasks
    from unittest.mock import Mock

    welcome = Mock()
    recovery = Mock()
    monkeypatch.setattr(tasks.welcome, "delay", welcome)
    monkeypatch.setattr(tasks.recovery, "delay", recovery)
    auth = "/api/auth/"
    credentials = {"username":"rita","password":"long-demo-phrase"}
    email = {"email":"rita@example.com"}
    signup = credentials | email | {"full_name":"Rita Singh", "unit":"B-302"}
    assert client.post(auth+"signup/",json=signup | {"role":"facility"}).status_code == 422
    assert client.post(auth+"signup/",json=signup).status_code == 201
    assert client.post(auth+"signup/",json=signup).status_code == 409
    welcome.assert_called_once()
    tokens = client.post(auth+"login/",json=credentials).json()
    client.headers["Authorization"] = "Bearer "+tokens["access"]
    assert client.get(auth+"me/").json()["role"] == "tenant"
    profile = client.get(auth+"me/").json()
    assert profile["full_name"] == "Rita Singh" and profile["unit"] == "B-302"
    change = {"current_password":credentials["password"], "new_password":"replacement-password"}
    assert client.post(auth+"change-password/",json=change).status_code == 204
    assert client.get(auth+"me/").status_code == 401
    assert client.post(auth+"refresh/",json={"refresh":tokens["refresh"]}).status_code == 401
    result = client.post(auth+"forgot-password/",json=email)
    assert result.json() == client.post(auth+"forgot-password/",json={"email":"unknown@example.com"}).json()
    recovery.assert_called_once()
    db = app.dependency_overrides[get_db]()
    from contextlib import nullcontext
    monkeypatch.setattr(tasks,"Session",lambda:nullcontext(db))
    mail = Mock()
    monkeypatch.setattr(tasks,"deliver",mail)
    tasks.recovery.run(*recovery.call_args.args)
    code = mail.call_args.args[2].splitlines()[2]
    reset = {"code":code, "new_password":"recovered-password"}
    assert client.post(auth+"reset-password/",json=reset).status_code == 204
    assert client.post(auth+"reset-password/",json=reset).status_code == 400
    assert client.post(auth+"login/",json=credentials | {"password":reset["new_password"]}).status_code == 200


def test_terminal_otp(client, monkeypatch, capsys):
    import local_otp
    from sqlalchemy import select

    monkeypatch.setattr(local_otp, "enabled", lambda: True)
    db = app.dependency_overrides[get_db]()
    user = db.scalar(select(User).where(User.username == "sam"))
    user.email = "sam@example.com"
    db.commit()
    auth = "/api/auth/"
    email = {"email": user.email}

    def request_code():
        response = client.post(auth+"forgot-password/", json=email)
        assert response.json() == {"delivery": "terminal"}
        output = capsys.readouterr().out
        code = output.split("OTP: ")[1][:6]
        assert code.isdigit() and code not in response.text
        return code

    def verify(code, address=email):
        return client.post(auth+"reset-password/", json=address | {
            "code":code, "new_password":"new-test-password"
        }).status_code

    code = request_code()
    assert verify(code, {"email":"jay@example.com"}) == 400
    wrong = "000000" if code != "000000" else "111111"
    for _ in range(5):
        assert verify(wrong) == 400
    assert verify(code) == 400
    code = request_code()
    user.reset_expires = 1
    db.commit()
    assert verify(code) == 400
    code = request_code()
    assert verify(code) == 204
    assert verify(code) == 400


def test_local_manager_password(client):
    from manager import set_password

    db = app.dependency_overrides[get_db]()
    secret = "local-demo-password"
    db.add(User(username="manager1", role="tenant", password_hash=hashed))
    db.add(User(username="manager2", role="facility", password_hash=hashed))
    db.commit()
    with pytest.raises(ValueError):
        set_password(db, "manager1", secret, secret)
    login(client, "manager2")
    set_password(db, "manager2", secret, secret)
    assert client.get("/api/auth/me/").status_code == 401
    tokens = client.post("/api/auth/login/", json={"username": "manager2", "password": secret}).json()
    client.headers["Authorization"] = "Bearer " + tokens["access"]
    assert client.get("/api/auth/me/").json()["role"] == "facility"
    assert client.get("/api/staff/").status_code == 200


def test_create_manager(client):
    from manager import set_password

    db = app.dependency_overrides[get_db]()
    secret = "local-demo-password"
    with pytest.raises(ValueError):
        set_password(db, "sam", secret, secret, create=True)
    with pytest.raises(ValueError):
        set_password(db, "alex", secret, "mismatch", create=True)
    set_password(db, "alex", secret, secret, create=True)
    tokens = client.post("/api/auth/login/", json={"username": "alex", "password": secret}).json()
    client.headers["Authorization"] = "Bearer " + tokens["access"]
    assert client.get("/api/staff/").status_code == 200


def test_web_only_photo(client, monkeypatch):
    from base64 import b64encode
    from io import BytesIO
    from PIL import Image
    import tasks

    monkeypatch.setattr(tasks, "web_only", True)
    queued = Mock()
    monkeypatch.setattr(tasks.process_photo, "delay", queued)
    login(client)
    image = BytesIO()
    Image.new("RGB", (80, 60)).save(image, "PNG")
    result = submit(client, photo=b64encode(image.getvalue()).decode())
    assert result.json()["photo_status"] == "ready"
    queued.assert_not_called()


def test_manager_review(client, monkeypatch):
    import suggestions

    login(client)
    ticket = submit(client, title="Tap leak", description="Call Alex on 5551234").json()
    path = url + str(ticket["id"]) + "/"
    review = {"category": "Plumbing", "priority": "High"}
    assert client.post(path + "suggest/").status_code == 403
    assert client.put(path + "review/", json=review).status_code == 403
    login(client, "manager")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    assert client.post(path + "suggest/").status_code == 503
    monkeypatch.setenv("GEMINI_API_KEY", "test-only")
    post = Mock()
    monkeypatch.setattr(suggestions.httpx, "post", post)
    post.return_value.json.return_value = {
        "candidates": [{"content": {"parts": [{"text": '{"category":"Plumbing","priority":"High"}'}]}}]
    }
    assert client.post(path + "suggest/").json() == review
    prompt = post.call_args.kwargs["json"]["contents"][0]["parts"][0]["text"]
    assert "tap leak" in prompt and "Alex" not in prompt and "5551234" not in prompt
    assert client.get(path).json()["category"] is None
    assert client.put(path + "review/", json=review | {"priority": "wrong"}).status_code == 422
    assert client.put(path + "review/", json=review | {"priority": "Low"}).status_code == 200
    saved = client.get(path).json()
    assert saved["priority"] == "Low" and saved["status"] == "open"
    assert client.post(path + "suggest/").status_code == 409


def test_ai_failure(client, monkeypatch):
    import suggestions

    login(client)
    path = url + str(submit(client).json()["id"]) + "/"
    login(client, "manager")
    monkeypatch.setenv("GEMINI_API_KEY", "test-only")
    post = Mock()
    monkeypatch.setattr(suggestions.httpx, "post", post)
    post.return_value.json.return_value = {"candidates": []}
    assert client.post(path + "suggest/").status_code == 503
    post.side_effect = suggestions.httpx.TimeoutException("test")
    assert client.post(path + "suggest/").status_code == 503
    assert client.put(path + "review/", json={"category":"Other", "priority":"Medium"}).status_code == 200


def test_suggestion_limit(monkeypatch):
    from collections import deque
    from fastapi import HTTPException
    import suggestions

    monkeypatch.setattr(suggestions, "calls", deque())
    for _ in range(5):
        suggestions.check_limit()
    with pytest.raises(HTTPException) as error:
        suggestions.check_limit()
    assert error.value.status_code == 429
