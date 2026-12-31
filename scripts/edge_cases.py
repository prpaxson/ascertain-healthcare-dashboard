"""Check patient and note validation, integrity, and error responses over HTTP."""

import sys
from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode
from uuid import uuid4

from smoke import call


def cases(base):
    for query in (
        {"page": 0}, {"page_size": 0}, {"page_size": 101}, {"page": "bad"},
        {"status": "unknown"}, {"sort": "unknown"}, {"q": "x" * 101},
    ):
        call(base, "/patients?" + urlencode(query), status=422)
    for literal in ("%_", "\\"):
        assert call(base, "/patients?" + urlencode({"q": literal}))["items"] == []

    marker = uuid4().hex
    patient = {
        "first_name": "Validation",
        "last_name": "Fixture",
        "date_of_birth": "1986-06-15",
        "email": f"validation-{marker}@example.com",
        "phone": "415-555-0131",
        "address": "10 Juniper Way",
        "status": "active",
        "blood_type": "Unknown",
        "conditions": [],
        "allergies": [],
    }

    invalid_fields = {
        "first_name": "  ",
        "email": "invalid-email",
        "phone": "not a phone",
        "address": "",
        "date_of_birth": "2099-01-01",
        "last_visit": "1985-01-01",
        "status": "archived",
        "blood_type": "Z+",
        "allergies": ["x" * 101],
        "conditions": ["Condition"] * 31,
    }
    for field, value in invalid_fields.items():
        detail = call(base, "/patients", "POST", {**patient, field: value}, status=422)["detail"]
        assert detail[0]["loc"][:1] == ["body"]
        if field not in {"date_of_birth", "last_visit"}:
            assert detail[0]["loc"][1] == field
    missing = {key: value for key, value in patient.items() if key != "last_name"}
    call(base, "/patients", "POST", missing, status=422)
    call(base, "/patients/0", status=422)

    charts = []
    try:
        for payload in (patient, {**patient, "email": f"second-{marker}@example.com"}):
            created = call(base, "/patients", "POST", payload, status=201)
            charts.append(f'/patients/{created["id"]}')
        chart, other_chart = charts
        assert call(base, chart)["last_visit"] is None
        assert call(base, chart)["postal_address"] is None
        today = datetime.now(UTC).date().isoformat()
        before = call(base, "/overview")
        call(base, chart, "PUT", {**patient, "last_visit": today, "next_appointment": today})
        after = call(base, "/overview")
        assert after == {key: count + 1 for key, count in before.items()}
        structured = {"line1": patient["address"], "city": "Example City", "postal_code": "90000"}
        updated = call(base, chart, "PUT", {**patient, "middle_name": "Fixture", "postal_address": structured})
        assert updated["middle_name"] == "Fixture"
        assert updated["postal_address"]["city"] == "Example City"
        retained = call(base, chart, "PUT", {**patient, "address": updated["address"]})
        assert retained["postal_address"] == updated["postal_address"]
        assert retained["middle_name"] == "Fixture"
        cleared = call(base, chart, "PUT", patient)
        assert cleared["postal_address"] is None and cleared["address"] == patient["address"]
        visit = "2025-03-15"
        call(base, chart, "PUT", {**patient, "last_visit": visit})
        chart_id = int(chart.rsplit("/", 1)[1])
        query = {"q": f"PT-{chart_id:04}", "blood_type": "Unknown", "visit_from": visit, "visit_to": visit}
        matching = call(base, "/patients?" + urlencode(query))
        assert [row["id"] for row in matching["items"]] == [chart_id]
        assert call(base, "/patients?" + urlencode({**query, "blood_type": "AB-"}))["total"] == 0
        assert call(base, "/patients?q=PT-99999999999999999999")["total"] == 0
        call(base, "/patients?visit_from=2025-04-01&visit_to=2025-03-01", status=422)
        invalid_update = {**patient, "email": "invalid-email", "status": "inactive"}
        call(base, chart, "PUT", invalid_update, status=422)
        assert call(base, chart)["status"] == "active"

        notes = chart + "/notes"
        timestamp = datetime.now(UTC)
        valid = {"content": "Valid note", "timestamp": timestamp.isoformat()}
        for patch in (
            {"content": "  "}, {"content": "n" * 4001}, {"timestamp": "invalid"},
            {"timestamp": timestamp.replace(tzinfo=None).isoformat()},
        ):
            call(base, notes, "POST", {**valid, **patch}, status=422)
        assert call(base, notes) == []
        assert call(base, chart + "/summary")["source_note_ids"] == []

        ids = []
        for index in range(4):
            note = call(base, notes, "POST", {
                "content": f"Synthetic note {index}.",
                "timestamp": (timestamp + timedelta(seconds=index)).isoformat(),
            }, status=201)
            ids.append(note["id"])
        assert [note["id"] for note in call(base, notes)] == list(reversed(ids))
        assert call(base, chart + "/summary")["source_note_ids"] == ids[1:]
        call(base, f"{other_chart}/notes/{ids[-1]}", "DELETE", status=404)
        assert call(base, chart + "/summary")["source_note_ids"] == ids[1:]
        call(base, f"{notes}/{ids[-1]}", "DELETE", status=204)
        call(base, f"{notes}/{ids[-1]}", "DELETE", status=404)
        assert call(base, chart + "/summary")["source_note_ids"] == ids[:3]

        past = timestamp - timedelta(days=30)
        procedure = {"procedure": "Left wrist repair", "performed_on": past.date().isoformat(), "status": "recovering"}
        older = call(base, notes, "POST", {
            "content": "Recovery recorded for the left wrist procedure.",
            "timestamp": past.isoformat(),
            "recovery": procedure,
        }, status=201)
        current = call(base, chart + "/summary")
        assert older["id"] not in current["source_note_ids"]
        assert current["recoveries"] == [{
            "procedure": procedure["procedure"], "performed_on": procedure["performed_on"],
            "source_note_id": older["id"],
            "expected_end": (past.date() + timedelta(days=42)).isoformat(),
            "within_estimate": True,
        }]
        for label, age, days in (
            ("Recent follow-up", 48, 42), ("Outside follow-up", 80, 42), ("Undated estimate", 1, None)
        ):
            performed = timestamp - timedelta(days=age)
            call(base, notes, "POST", {
                "timestamp": performed.isoformat(), "content": "Procedure recorded.",
                "recovery": {"procedure": label, "performed_on": performed.date().isoformat(), "estimated_days": days},
            }, status=201)
        after_estimate = call(base, chart + "/summary")["recoveries"]
        assert {row["procedure"]: row["within_estimate"] for row in after_estimate} == {
            "Left wrist repair": True, "Recent follow-up": False,
        }
        resolved = call(base, notes, "POST", {
            "content": "Recovery marked resolved in the chart.", "timestamp": timestamp.isoformat(),
            "recovery": {**procedure, "procedure": "left  wrist repair", "status": "resolved"},
        }, status=201)
        assert [row["procedure"] for row in call(base, chart + "/summary")["recoveries"]] == ["Recent follow-up"]
        call(base, f'{notes}/{resolved["id"]}', "DELETE", status=204)
        assert call(base, chart + "/summary")["recoveries"][0]["source_note_id"] == older["id"]
        call(base, notes, "POST", {
            "content": "Invalid recovery date.", "timestamp": past.isoformat(),
            "recovery": {**procedure, "performed_on": timestamp.date().isoformat()},
        }, status=422)
    finally:
        for chart in charts:
            call(base, chart, "DELETE", status=204)

    for chart in charts:
        call(base, chart, status=404)
        call(base, chart + "/notes", status=404)
        call(base, chart + "/summary", status=404)
        call(base, chart, "PUT", patient, status=404)
        call(base, chart, "DELETE", status=404)
    print("Passed API validation, missing-record, empty-summary, and note-ownership cases.")


if __name__ == "__main__":
    cases((sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173/api").rstrip("/"))
