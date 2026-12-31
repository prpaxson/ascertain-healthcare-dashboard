"""Verify the API against an isolated running demo database."""

import json
import sys
from datetime import UTC, datetime
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from uuid import uuid4


def call(base, path, method="GET", body=None, status=200):
    request = Request(
        base + path,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Content-Type": "application/json"},
        method=method,
    )
    try:
        result = urlopen(request, timeout=8)
    except HTTPError as error:
        result = error
    with result:
        data = result.read()
        assert result.status == status, (method, path, result.status, data)
        return json.loads(data) if data else None


def smoke(base):
    assert call(base, "/health") == {"status": "ok"}
    first = call(base, "/patients?page_size=8&sort=name")
    assert first["total"] >= 20
    second = call(base, "/patients?page=2&page_size=8&sort=name")
    assert len(first["items"]) == len(second["items"]) == 8
    assert not ({item["id"] for item in first["items"]} & {item["id"] for item in second["items"]})
    filtered = call(base, "/patients?status=follow_up")
    assert filtered["total"] == first["counts"]["follow_up"]
    assert all(item["status"] == "follow_up" for item in filtered["items"])
    assert call(base, "/patients?q=%25")["total"] == 0
    call(base, "/patients?page_size=101", status=422)

    patient = {
        "first_name": "Smoke",
        "last_name": "Test",
        "date_of_birth": "1986-06-15",
        "email": f"smoke-{uuid4().hex}@example.com",
        "phone": "415-555-0131",
        "address": "10 Juniper Way",
        "status": "active",
        "blood_type": "A+",
        "conditions": ["Asthma"],
        "allergies": ["Latex"],
    }
    call(base, "/patients", "POST", {**patient, "date_of_birth": "2099-01-01"}, status=422)
    created = call(base, "/patients", "POST", patient, status=201)
    chart = f'/patients/{created["id"]}'
    note_input = {"timestamp": datetime.now(UTC).isoformat(), "content": "Synthetic follow-up note."}
    try:
        assert call(base, chart)["email"] == patient["email"]
        search = urlencode({"q": patient["email"]})
        assert call(base, f"/patients?{search}")["total"] == 1
        updated = call(base, chart, "PUT", {**patient, "status": "follow_up"})
        assert updated["status"] == "follow_up"
        assert call(base, chart + "/notes") == []
        note = call(base, chart + "/notes", "POST", note_input, status=201)
        assert call(base, chart + "/notes") == [note]
        summary = call(base, chart + "/summary")
        assert summary["name"] == "Smoke Test"
        assert summary["blood_type"] == "A+"
        assert summary["conditions"] == ["Asthma"] and summary["allergies"] == ["Latex"]
        assert note_input["content"] in summary["narrative"]
        assert summary["source_note_ids"] == [note["id"]]
        call(base, f'{chart}/notes/{note["id"]}', "DELETE", status=204)
        assert call(base, chart + "/summary")["source_note_ids"] == []
        call(base, chart + "/notes", "POST", note_input, status=201)
    finally:
        call(base, chart, "DELETE", status=204)
    call(base, chart, status=404)
    call(base, chart + "/notes", "POST", note_input, status=404)
    print("Passed API smoke checks against PostgreSQL.")


if __name__ == "__main__":
    smoke((sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000").rstrip("/"))
