import os
from contextlib import asynccontextmanager
from datetime import date
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Path, Query
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from psycopg import Connection, OperationalError, sql
from psycopg.types.json import Jsonb
from psycopg_pool import PoolTimeout

from db import database, initialize, pool
from models import BloodType, Note, NoteInput, OverviewCounts, Patient, PatientInput, PatientPage, Status, Summary
from request_log import log_request


@asynccontextmanager
async def lifespan(_app):
    pool.open()
    try:
        pool.wait()
        if os.getenv("AUTO_MIGRATE", "true").lower() == "true":
            initialize()
        yield
    finally:
        pool.close()


app = FastAPI(title="Patient Registry API", version="1.0", lifespan=lifespan)
app.middleware("http")(log_request)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=os.getenv("ALLOWED_HOSTS", "localhost,127.0.0.1").split(","),
)
DB = Annotated[Connection, Depends(database, scope="function")]
ID = Annotated[int, Path(ge=1, le=2**63 - 1)]
# Only allow named SQL expressions. The final ID makes tied rows deterministic across pages.
ORDER = {
    "name": "lower(last_name), lower(first_name), id",
    "name_desc": "lower(last_name) DESC, lower(first_name) DESC, id",
    "visit": "last_visit DESC NULLS LAST, id",
    "appointment": "CASE WHEN next_appointment >= CURRENT_DATE THEN next_appointment END ASC NULLS LAST, id",
    "age": "date_of_birth, id",
    "age_asc": "date_of_birth DESC, id",
}


@app.exception_handler(PoolTimeout)
@app.exception_handler(OperationalError)
async def database_unavailable(_request, _error):
    return JSONResponse({"detail": "The patient database is temporarily unavailable."}, status_code=503)


@app.exception_handler(RequestValidationError)
async def invalid_request(_request, error):
    # Return field guidance without reflecting submitted record data.
    detail = [
        {key: issue[key] for key in ("loc", "msg", "type")}
        for issue in error.errors()
    ]
    return JSONResponse({"detail": detail}, status_code=422)


@app.get("/health")
def health():
    return {"status": "ok"}


def with_age(patient):
    birth = patient["date_of_birth"]
    today = date.today()
    return {**patient, "age": today.year - birth.year - ((today.month, today.day) < (birth.month, birth.day))}


def find_patient(conn, patient_id):
    patient = conn.execute("SELECT * FROM patients WHERE id = %s", (patient_id,)).fetchone()
    if patient is None:
        raise HTTPException(404, "Patient record was not found.")
    return patient


@app.get("/patients", response_model=PatientPage)
def patients(
    conn: DB,
    page: Annotated[int, Query(ge=1, le=10_000_000)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 8,
    q: Annotated[str, Query(max_length=100)] = "",
    status: Status | None = None,
    sort: Literal["name", "name_desc", "visit", "appointment", "age", "age_asc"] = "name",
    blood_type: BloodType | None = None,
    clinician: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    visit_from: date | None = None,
    visit_to: date | None = None,
    upcoming: bool = False,
):
    """Return a bounded worklist and registry-wide status counts from one snapshot."""
    if visit_from and visit_to and visit_from > visit_to:
        raise HTTPException(422, "Last visit start date must come before or match the end date.")

    filters = []
    params = []
    chart = q.strip().upper().removeprefix("PT-")
    if q.strip().upper().startswith("PT-") and chart.isascii() and chart.isdecimal():
        chart_id = int(chart)
        if chart_id <= 2**63 - 1:
            filters.append("id = %s")
            params.append(chart_id)
        else:
            filters.append("FALSE")
    # Preserve literal user input when a term contains SQL LIKE wildcard characters.
    for term in q.split() if not filters else ():
        escaped = term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        filters.append("concat_ws(' ', first_name, middle_name, last_name, preferred_name, email, primary_care_clinician) ILIKE %s")
        params.append(f"%{escaped}%")
    if status:
        filters.append("status = %s")
        params.append(status)
    for value, condition in (
        (blood_type, "blood_type = %s"),
        (clinician, "primary_care_clinician = %s"),
        (visit_from, "last_visit >= %s"),
        (visit_to, "last_visit <= %s"),
    ):
        if value is not None:
            filters.append(condition)
            params.append(value)
    if upcoming:
        filters.append("next_appointment >= CURRENT_DATE")
    where = sql.SQL(" WHERE " + " AND ".join(filters)) if filters else sql.SQL("")

    # Give the page, filtered total, and registry counts the same snapshot.
    conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
    total = conn.execute(sql.SQL("SELECT count(*) AS total FROM patients") + where, params).fetchone()["total"]
    rows = conn.execute(
        sql.SQL("SELECT * FROM patients") + where
        + sql.SQL(" ORDER BY " + ORDER[sort] + " LIMIT %s OFFSET %s"),
        [*params, page_size, (page - 1) * page_size],
    ).fetchall()
    return PatientPage(items=[with_age(row) for row in rows], total=total,
                       page=page, page_size=page_size, counts=registry_counts(conn))


def registry_counts(conn):
    """Keep status totals global so the overview and directory tabs agree."""
    counts = dict.fromkeys(["active", "follow_up", "inactive"], 0)
    counts.update({
        row["status"]: row["total"]
        for row in conn.execute("SELECT status, count(*) AS total FROM patients GROUP BY status")
    })
    return counts


@app.get("/overview", response_model=OverviewCounts)
def overview(conn: DB):
    """Count patient charts once per time window, using the registry's date convention."""
    return conn.execute("""
        SELECT count(*) FILTER (WHERE next_appointment = CURRENT_DATE) AS scheduled_today,
               count(*) FILTER (WHERE next_appointment >= date_trunc('week', CURRENT_DATE)
                                  AND next_appointment < date_trunc('week', CURRENT_DATE) + INTERVAL '7 days')
                   AS scheduled_this_week,
               count(*) FILTER (WHERE last_visit >= date_trunc('month', CURRENT_DATE)
                                  AND last_visit <= CURRENT_DATE) AS seen_this_month
        FROM patients
    """).fetchone()


@app.get("/clinicians", response_model=list[str])
def clinicians(conn: DB):
    rows = conn.execute("""
        SELECT name FROM (
            SELECT DISTINCT primary_care_clinician AS name
            FROM patients WHERE primary_care_clinician IS NOT NULL
        ) AS clinicians
        ORDER BY lower(name), name
    """).fetchall()
    return [row["name"] for row in rows]


@app.get("/patients/{patient_id}", response_model=Patient)
def patient(patient_id: ID, conn: DB):
    return with_age(find_patient(conn, patient_id))


def patient_fields(data, *, exclude=None):
    fields = data.model_dump(exclude=exclude)
    if fields.get("postal_address") is not None:
        fields["postal_address"] = Jsonb(fields["postal_address"])
    return fields


@app.post("/patients", response_model=Patient, status_code=201)
def create_patient(data: PatientInput, conn: DB):
    fields = patient_fields(data)
    columns = sql.SQL(", ").join(map(sql.Identifier, fields))
    values = sql.SQL(", ").join(sql.Placeholder() for _ in fields)
    query = sql.SQL("INSERT INTO patients ({}) VALUES ({}) RETURNING *").format(columns, values)
    return with_age(conn.execute(query, tuple(fields.values())).fetchone())


@app.put("/patients/{patient_id}", response_model=Patient)
def update_patient(patient_id: ID, data: PatientInput, conn: DB):
    # Older clients can omit the newer optional fields; explicit null still clears them.
    optional_fields = {"preferred_name", "middle_name", "postal_address", "primary_care_clinician", "next_appointment"}
    fields = patient_fields(data, exclude=optional_fields - data.model_fields_set)
    assignments = [sql.SQL("{} = %s").format(sql.Identifier(field)) for field in fields]
    params = list(fields.values())
    if "postal_address" not in fields:
        # A legacy edit can retain the structured parts only if its address text still matches.
        assignments.append(sql.SQL("postal_address = CASE WHEN address = %s THEN postal_address END"))
        params.append(data.address)
    query = sql.SQL("UPDATE patients SET {} WHERE id = %s RETURNING *").format(sql.SQL(", ").join(assignments))
    row = conn.execute(query, (*params, patient_id)).fetchone()
    if row is None:
        raise HTTPException(404, "Patient record was not found.")
    return with_age(row)


@app.delete("/patients/{patient_id}", status_code=204)
def delete_patient(patient_id: ID, conn: DB):
    if not conn.execute("DELETE FROM patients WHERE id = %s", (patient_id,)).rowcount:
        raise HTTPException(404, "Patient record was not found.")


NOTE_FIELDS = sql.SQL("""
    id, "timestamp", content,
    CASE WHEN recovery_procedure IS NOT NULL THEN
        jsonb_build_object('procedure', recovery_procedure, 'performed_on', recovery_on, 'status', recovery_status, 'estimated_days', recovery_days)
    END AS recovery
""")


@app.get("/patients/{patient_id}/notes", response_model=list[Note])
def notes(patient_id: ID, conn: DB):
    find_patient(conn, patient_id)
    return conn.execute(
        sql.SQL('SELECT {} FROM notes WHERE patient_id = %s ORDER BY "timestamp" DESC, id DESC').format(NOTE_FIELDS),
        (patient_id,),
    ).fetchall()


@app.post("/patients/{patient_id}/notes", response_model=Note, status_code=201)
def add_note(patient_id: ID, data: NoteInput, conn: DB):
    # Hold the parent against concurrent deletion until this note is committed.
    recovery = data.recovery
    row = conn.execute(
        sql.SQL("""INSERT INTO notes (patient_id, "timestamp", content, recovery_procedure, recovery_on, recovery_status, recovery_days)
           SELECT id, %s, %s, %s, %s, %s, %s FROM patients WHERE id = %s FOR KEY SHARE
           RETURNING {}""").format(NOTE_FIELDS),
        (data.timestamp, data.content, recovery.procedure if recovery else None,
         recovery.performed_on if recovery else None, recovery.status if recovery else None,
         recovery.estimated_days if recovery else None, patient_id),
    ).fetchone()
    if row is None:
        raise HTTPException(404, "Patient record was not found.")
    return row


@app.delete("/patients/{patient_id}/notes/{note_id}", status_code=204)
def delete_note(patient_id: ID, note_id: ID, conn: DB):
    if not conn.execute("DELETE FROM notes WHERE patient_id = %s AND id = %s", (patient_id, note_id)).rowcount:
        raise HTTPException(404, "Note was not found for this patient.")


@app.get("/patients/{patient_id}/summary", response_model=Summary)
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
