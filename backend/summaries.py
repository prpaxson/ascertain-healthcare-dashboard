"""Build chart summaries from recent notes and active recovery evidence."""

from fastapi import APIRouter

from dependencies import DB, ID
from models import Summary
from patients import find_patient, with_age

router = APIRouter()


@router.get("/patients/{patient_id}/summary", response_model=Summary)
def summary(patient_id: ID, conn: DB):
    """Build a deterministic, source-linked summary from the chart and recent notes."""
    conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
    patient = with_age(find_patient(conn, patient_id))
    recent = conn.execute(
        """SELECT id, "timestamp", content FROM notes WHERE patient_id = %s
           ORDER BY "timestamp" DESC, id DESC LIMIT 3""",
        (patient_id,),
    ).fetchall()
    # Read the latest procedure entry, then retain the estimate and a one-month follow-up window.
    # An elapsed estimate is a follow-up cue. Earlier explicit resolutions remain respected.
    recoveries = conn.execute(
        """SELECT recovery_procedure AS procedure, recovery_on AS performed_on, id AS source_note_id,
                  recovery_on + recovery_days AS expected_end,
                  CURRENT_DATE < recovery_on + recovery_days AS within_estimate
           FROM (
               SELECT DISTINCT ON (lower(recovery_procedure), recovery_on)
                      recovery_procedure, recovery_on, recovery_status, recovery_days, "timestamp", id
               FROM notes WHERE patient_id = %s AND recovery_procedure IS NOT NULL
               ORDER BY lower(recovery_procedure), recovery_on, "timestamp" DESC, id DESC
           ) AS latest
           WHERE recovery_status <> 'resolved' AND recovery_days IS NOT NULL
             AND CURRENT_DATE <= recovery_on + recovery_days + INTERVAL '1 month'
           ORDER BY recovery_on DESC, lower(recovery_procedure), id""",
        (patient_id,),
    ).fetchall()
    # Select the most recent evidence in SQL and quote it in chronological order.
    # The template introduces no clinical conclusions and requires no external model.
    narrative = "No chart notes have been recorded."
    if recent:
        excerpts = []
        for note in reversed(recent):
            content = " ".join(note["content"].split())
            if len(content) > 300:
                content = content[:297].rsplit(" ", 1)[0] + "…"
            label = note["timestamp"].strftime("%b %d, %Y")
            excerpts.append(f'On {label}, the chart records “{content}”')
        narrative = " ".join(excerpts)
    name = " ".join(patient[field] for field in ("first_name", "middle_name", "last_name") if patient[field])
    return Summary(name=name, age=patient["age"],
                   blood_type=patient["blood_type"], conditions=patient["conditions"],
                   allergies=patient["allergies"], narrative=narrative,
                   source_note_ids=[note["id"] for note in reversed(recent)], recoveries=recoveries)
