"""Patient profiles, directory queries, and registry scheduling metrics."""

from datetime import UTC, date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from psycopg import sql
from psycopg.types.json import Jsonb

from dependencies import DB, ID
from models import BloodType, OverviewCounts, Patient, PatientInput, PatientPage, Status

router = APIRouter()

# Only allow named SQL expressions. The final ID makes tied rows deterministic across pages.
ORDER = {
    "name": "lower(last_name), lower(first_name), id",
    "name_desc": "lower(last_name) DESC, lower(first_name) DESC, id",
    "visit": "last_visit DESC NULLS LAST, id",
    "appointment": "CASE WHEN next_appointment >= CURRENT_DATE THEN next_appointment END ASC NULLS LAST, id",
    "age": "date_of_birth, id",
    "age_asc": "date_of_birth DESC, id",
}


def with_age(patient):
    birth = patient["date_of_birth"]
    today = datetime.now(UTC).date()
    return {**patient, "age": today.year - birth.year - ((today.month, today.day) < (birth.month, birth.day))}


def find_patient(conn, patient_id):
    patient = conn.execute("SELECT * FROM patients WHERE id = %s", (patient_id,)).fetchone()
    if patient is None:
        raise HTTPException(404, "Patient record was not found.")
    return patient


@router.get("/patients", response_model=PatientPage)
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


@router.get("/overview", response_model=OverviewCounts)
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


@router.get("/clinicians", response_model=list[str])
def clinicians(conn: DB):
    rows = conn.execute("""
        SELECT name FROM (
            SELECT DISTINCT primary_care_clinician AS name
            FROM patients WHERE primary_care_clinician IS NOT NULL
        ) AS clinicians
        ORDER BY lower(name), name
    """).fetchall()
    return [row["name"] for row in rows]


@router.get("/patients/{patient_id}", response_model=Patient)
def patient(patient_id: ID, conn: DB):
    return with_age(find_patient(conn, patient_id))


def patient_fields(data, *, exclude=None):
    fields = data.model_dump(exclude=exclude)
    if fields.get("postal_address") is not None:
        fields["postal_address"] = Jsonb(fields["postal_address"])
    return fields


@router.post("/patients", response_model=Patient, status_code=201)
def create_patient(data: PatientInput, conn: DB):
    fields = patient_fields(data)
    columns = sql.SQL(", ").join(map(sql.Identifier, fields))
    values = sql.SQL(", ").join(sql.Placeholder() for _ in fields)
    query = sql.SQL("INSERT INTO patients ({}) VALUES ({}) RETURNING *").format(columns, values)
    return with_age(conn.execute(query, tuple(fields.values())).fetchone())


@router.put("/patients/{patient_id}", response_model=Patient)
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


@router.delete("/patients/{patient_id}", status_code=204)
def delete_patient(patient_id: ID, conn: DB):
    if not conn.execute("DELETE FROM patients WHERE id = %s", (patient_id,)).rowcount:
        raise HTTPException(404, "Patient record was not found.")
