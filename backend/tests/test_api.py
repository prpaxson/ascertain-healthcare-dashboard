from datetime import UTC, date, datetime
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from psycopg import OperationalError

import models
from db import database
from main import app


@pytest.fixture
def api():
    connection = MagicMock()

    def fake_database():
        yield connection

    app.dependency_overrides[database] = fake_database
    client = TestClient(app, base_url="http://localhost")
    try:
        yield client, connection
    finally:
        client.close()
        app.dependency_overrides.pop(database)


def test_health(api):
    client, connection = api
    assert client.get("/health").json() == {"status": "ok"}
    connection.execute.assert_not_called()


def test_missing_patient_uses_safe_route_template(api, caplog):
    client, connection = api
    connection.execute.return_value.fetchone.return_value = None
    with caplog.at_level("INFO", logger="uvicorn.error.requests"):
        response = client.get("/patients/4321?q=private-example")
    assert response.status_code == 404
    assert "route=/patients/{patient_id} status=404" in caplog.text
    assert "4321" not in caplog.text
    assert "private-example" not in caplog.text


def test_invalid_visit_range_returns_422_before_sql(api):
    client, connection = api
    response = client.get("/patients?visit_from=2025-02-01&visit_to=2025-01-01")
    assert response.status_code == 422
    assert "start date" in response.json()["detail"]
    connection.execute.assert_not_called()


def test_combined_filters_pass_bound_parameters(api):
    client, connection = api
    connection.execute.return_value.fetchone.return_value = {"total": 0}
    connection.execute.return_value.fetchall.return_value = []
    response = client.get("/patients", params={
        "q": "PT-0002", "blood_type": "A+", "status": "active",
        "visit_from": "2025-01-01", "visit_to": "2025-01-31", "page": 2,
    })
    assert response.status_code == 200
    assert response.json()["items"] == []
    count_call, page_call = connection.execute.call_args_list[1:3]
    values = [2, "active", "A+", date(2025, 1, 1), date(2025, 1, 31)]
    assert count_call.args[1] == values
    assert page_call.args[1] == [*values, 8, 8]


def test_temporary_database_failure_is_handled(api):
    client, connection = api
    connection.execute.side_effect = OperationalError("internal database connection details")
    response = client.get("/patients")
    assert response.status_code == 503
    assert response.json() == {"detail": "The patient database is temporarily unavailable."}


def test_validation_responses_do_not_echo_raw_chart_input(api):
    client, connection = api
    submitted_value = "Synthetic value longer than allowed " * 8
    response = client.post("/patients", json={"first_name": submitted_value})
    assert response.status_code == 422
    assert response.headers["cache-control"] == "no-store"
    assert submitted_value not in response.text
    assert all("input" not in issue for issue in response.json()["detail"])
    connection.execute.assert_not_called()


def test_unexpected_host_is_rejected(api):
    client, connection = api
    response = client.get("/patients", headers={"Host": "unexpected.invalid"})
    assert response.status_code == 400
    connection.execute.assert_not_called()


def test_visit_validation_uses_utc_date_at_local_midnight_boundary(monkeypatch):
    class LocalDate(date):
        @classmethod
        def today(cls):
            return date(2026, 12, 30)

    class FixedDateTime(datetime):
        @classmethod
        def now(cls, tz):
            return datetime(2026, 12, 31, 2, tzinfo=UTC).astimezone(tz)

    monkeypatch.setattr(models, "date", LocalDate)
    monkeypatch.setattr(models, "datetime", FixedDateTime)

    patient = models.PatientInput(
        first_name="Synthetic",
        last_name="Patient",
        date_of_birth="1980-01-01",
        email="synthetic@example.com",
        phone="415-555-0100",
        address="10 Juniper Way",
        blood_type="Unknown",
        status="active",
        allergies=[],
        conditions=[],
        last_visit="2026-12-31",
    )
    assert patient.last_visit == date(2026, 12, 31)
