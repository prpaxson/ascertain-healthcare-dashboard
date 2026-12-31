"""Verify input isolation and response protections on the local Compose demo."""

import json
import sys
from datetime import UTC, datetime, timedelta
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from uuid import uuid4

from smoke import call


def verify_bobby_fixture(base):
    name = "Bobby Tables"
    result = call(base, "/patients?" + urlencode({"q": name}))
    assert any(
        patient["email"] == "bobby.tables@example.com"
        and patient["preferred_name"] in (name, f"{name} O'Neil")
        for patient in result["items"]
    ), name


def scheduling_and_input_checks(base):
    today = datetime.now(UTC).date()
    marker = "Review" + uuid4().hex
    patient = {
        "first_name": "Robert (intake 'A'); review",
        "last_name": marker + " O'Neil",
        "preferred_name": "O'Neil; (intake_75%)",
        "primary_care_clinician": "Dr. Lane",
        "next_appointment": today.isoformat(),
        "date_of_birth": "1986-06-15",
        "email": f"{marker.lower()}@example.com",
        "phone": "415-555-0131",
        "address": "10 Juniper Way",
        "status": "active",
        "blood_type": "Unknown",
        "conditions": [],
        "allergies": [],
    }

    def listing(**params):
        return call(base, "/patients?" + urlencode({"q": marker, "sort": "appointment", **params}))

    def ids(document):
        return [entry["id"] for entry in document["items"]]

    records = []
    try:
        for offset in (6, None, 0, -2):
            next_date = (today + timedelta(days=offset)).isoformat() if offset is not None else None
            record = call(base, "/patients", "POST", {
                **patient, "next_appointment": next_date,
                "email": f"{marker.lower()}-{len(records)}@example.com",
            }, status=201)
            records.append(record["id"])
            assert record["preferred_name"] == patient["preferred_name"]
            assert record["first_name"] == patient["first_name"]
            assert record["last_name"] == patient["last_name"]
        later, unscheduled, first, past = records
        assert ids(listing()) == [first, later, unscheduled, past]
        assert ids(listing(upcoming="true")) == [first, later]
        assert ids(listing(q=f"{marker} {patient['preferred_name']} Dr. Lane")) == [first, later, unscheduled, past]
        assert ids(listing(q=f"{marker} {patient['first_name']} O'Neil")) == [first, later, unscheduled, past]
        assert ids(listing(q=f"{marker} intakeX75Z")) == []

        chart = f"/patients/{first}"
        profile = call(base, chart)
        preferred = "D'Arcy; check-in_80%"
        changed = call(base, chart, "PUT", {
            **patient, "email": profile["email"], "preferred_name": preferred,
            "last_name": marker + " D'Arcy; (reviewed)", "next_appointment": None,
        })
        assert changed["preferred_name"] == preferred
        assert changed["next_appointment"] is None
        assert ids(listing(upcoming="true")) == [later]
        reread = call(base, chart)
        assert reread["preferred_name"] == preferred
        assert reread["last_name"] == marker + " D'Arcy; (reviewed)"

        note_text = "Please reschedule the visit. Patient discussed 75%; clinician's message recorded."
        note = call(base, chart + "/notes", "POST", {
            "timestamp": datetime.now(UTC).isoformat(), "content": note_text,
        }, status=201)
        summary = call(base, chart + "/summary")
        assert note_text in summary["narrative"] and summary["source_note_ids"] == [note["id"]]
        assert call(base, chart)["next_appointment"] is None
        assert call(base, f"/patients/{later}")["preferred_name"] == patient["preferred_name"]
        assert listing()["total"] == len(records)
    finally:
        for record_id in records:
            call(base, f"/patients/{record_id}", "DELETE", status=204)


def response_checks(base):
    with urlopen(base + "/patients?page_size=1", timeout=8) as response:
        assert response.getheader("Cache-Control") == "no-store"
        assert response.getheader("X-Content-Type-Options") == "nosniff"
        policy = response.getheader("Content-Security-Policy")
        assert "script-src 'self'" in policy and "frame-ancestors 'none'" in policy
        assert response.getheader("Referrer-Policy") == "no-referrer"

    request = Request(
        base + "/patients", data=json.dumps({"first_name": "z" * 70_000}).encode(),
        headers={"Content-Type": "application/json"}, method="POST",
    )
    try:
        with urlopen(request, timeout=8):
            raise AssertionError("The proxy accepted an oversized request.")
    except HTTPError as error:
        with error:
            assert error.code == 413


if __name__ == "__main__":
    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173/api").rstrip("/")
    response_checks(base)
    verify_bobby_fixture(base)
    scheduling_and_input_checks(base)
    print("Passed scheduling, SQL value isolation, note handling, and response protections.")
