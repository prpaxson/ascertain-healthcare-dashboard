"""Read, write, and delete clinical notes scoped to a patient chart."""

from fastapi import APIRouter, HTTPException
from psycopg import sql

from dependencies import DB, ID
from models import Note, NoteInput
from patients import find_patient

router = APIRouter()


NOTE_FIELDS = sql.SQL("""
    id, "timestamp", content,
    CASE WHEN recovery_procedure IS NOT NULL THEN
        jsonb_build_object('procedure', recovery_procedure, 'performed_on', recovery_on, 'status', recovery_status, 'estimated_days', recovery_days)
    END AS recovery
""")


@router.get("/patients/{patient_id}/notes", response_model=list[Note])
def notes(patient_id: ID, conn: DB):
    find_patient(conn, patient_id)
    return conn.execute(
        sql.SQL('SELECT {} FROM notes WHERE patient_id = %s ORDER BY "timestamp" DESC, id DESC').format(NOTE_FIELDS),
        (patient_id,),
    ).fetchall()


@router.post("/patients/{patient_id}/notes", response_model=Note, status_code=201)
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


@router.delete("/patients/{patient_id}/notes/{note_id}", status_code=204)
def delete_note(patient_id: ID, note_id: ID, conn: DB):
    if not conn.execute("DELETE FROM notes WHERE patient_id = %s AND id = %s", (patient_id, note_id)).rowcount:
        raise HTTPException(404, "Note was not found for this patient.")
