import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ApiError,
  keys,
  request,
  type Note,
  type NoteInput,
  type Patient,
  type Summary,
} from "./api";
import { ProcedureFields } from "./RecoveryFields";
import {
  Avatar,
  BackLink,
  Dialog,
  ErrorState,
  formatDate,
  formatAppointment,
  patientName,
  nameOnFile,
  formatTimestamp,
  Loading,
  NotFound,
  Overflow,
  recordId,
  StatusPill,
} from "./ui";

export function Chart() {
  const { id = "" } = useParams();
  if (!/^[1-9]\d*$/.test(id)) return <NotFound patient />;
  return <PatientChart key={id} id={id} />;
}

function PatientChart({ id }: { id: string }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [confirm, setConfirm] = useState(false);
  const chart = useQuery({
    queryKey: keys.chart(id),
    queryFn: ({ signal }) => request<Patient>("/patients/" + id, { signal }),
  });
  const remove = useMutation({
    mutationFn: () => request<void>("/patients/" + id, { method: "DELETE" }),
    onSuccess: () => {
      navigate("/patients", { replace: true });
      void client.invalidateQueries({ queryKey: keys.list });
      void client.invalidateQueries({
        queryKey: keys.chart(id),
        refetchType: "none",
      });
    },
  });

  if (chart.error instanceof ApiError && chart.error.status === 404)
    return <NotFound patient />;
  if (!chart.data)
    return (
      <div className="page">
        <BackLink />
        {chart.error ? (
          <ErrorState error={chart.error} retry={() => void chart.refetch()} />
        ) : (
          <Loading label="Loading patient chart" />
        )}
      </div>
    );
  const patient = chart.data;
  const name = patientName(patient);
  return (
    <div className="page chart">
      <BackLink />
      {typeof location.state?.saved === "string" && (
        <p role="status" className="save-notice">
          {location.state.saved}
        </p>
      )}
      <header className="chart-header">
        <Avatar patient={patient} large />
        <div>
          <div className="record-id">{recordId(patient.id)}</div>
          <h1>{name}</h1>
          <StatusPill status={patient.status} />
        </div>
        <div className="chart-actions">
          <Link className="button" to={"edit"} state={location.state}>
            <Pencil size={16} /> Edit patient
          </Link>
          <Overflow label="Patient actions">
            <button
              className="button danger-text"
              onClick={() => {
                remove.reset();
                setConfirm(true);
              }}
            >
              <Trash2 size={16} /> Delete patient
            </button>
          </Overflow>
        </div>
      </header>
      <div className="chart-grid">
        <div className="chart-main">
          <PatientSummary id={id} />
          <PatientNotes id={id} />
        </div>
        <aside className="panel profile" aria-labelledby="profile-title">
          <h2 id="profile-title">Patient profile</h2>
          <dl>
            {patient.preferred_name && (
              <>
                <dt>Name on file</dt>
                <dd>{nameOnFile(patient)}</dd>
              </>
            )}
            <dt>Next appointment</dt>
            <dd>{formatAppointment(patient.next_appointment)}</dd>
            <dt>Primary care clinician</dt>
            <dd>{patient.primary_care_clinician || "Unassigned"}</dd>
            <dt>Date of birth</dt>
            <dd>
              {formatDate(patient.date_of_birth)} · {patient.age} years
            </dd>
            <dt>Last visit</dt>
            <dd>{formatDate(patient.last_visit)}</dd>
            <dt>Email</dt>
            <dd>{patient.email}</dd>
            <dt>Phone</dt>
            <dd>{patient.phone}</dd>
            <dt>Address</dt>
            <dd>{patient.address}</dd>
          </dl>
        </aside>
      </div>
      {confirm && (
        <Dialog
          title="Delete patient?"
          onClose={() => {
            if (!remove.isPending) setConfirm(false);
          }}
        >
          <p>
            Delete {name}’s chart and all its notes? This action is permanent.
          </p>
          {remove.error && <ErrorState error={remove.error} />}
          <div className="dialog-actions">
            <button
              className="button"
              disabled={remove.isPending}
              onClick={() => setConfirm(false)}
            >
              Cancel
            </button>
            <button
              className="button danger"
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              {remove.isPending ? "Deleting…" : "Delete patient"}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function useChartNotes(id: string) {
  return useQuery({
    queryKey: keys.notes(id),
    queryFn: ({ signal }) =>
      request<Note[]>(`/patients/${id}/notes`, { signal }),
  });
}

function PatientSummary({ id }: { id: string }) {
  const notes = useChartNotes(id).data;
  // The API returns newest first; labels count from the oldest note for this chart.
  const numbers = new Map(
    notes?.map((note, index) => [note.id, notes.length - index]),
  );
  const query = useQuery({
    queryKey: keys.summary(id),
    queryFn: ({ signal }) =>
      request<Summary>(`/patients/${id}/summary`, { signal }),
  });
  const data = query.data;
  return (
    <section className="panel summary-panel" aria-labelledby="summary-title">
      <h2 id="summary-title">
        <ClipboardList size={22} aria-hidden="true" /> Chart summary
      </h2>
      {query.isPending && <Loading label="Loading chart summary" rows={2} />}
      {query.error && (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      )}
      {data && (
        <>
          <dl className="clinical-facts">
            <div>
              <dt>Blood type</dt>
              <dd>{data.blood_type}</dd>
            </div>
            <div>
              <dt>Conditions</dt>
              <dd>{data.conditions.join(", ") || "None recorded"}</dd>
            </div>
            <div>
              <dt>Allergies</dt>
              <dd>{data.allergies.join(", ") || "None recorded"}</dd>
            </div>
          </dl>
          {data.recoveries.length > 0 && (
            <section
              className="recovery-summary"
              aria-label="Documented recovery"
            >
              <h3>Documented recovery</h3>
              <ul>
                {data.recoveries.map((update) => (
                  <li key={update.source_note_id}>
                    <div>
                      <strong>{update.procedure}</strong>
                      <p>
                        Performed {formatDate(update.performed_on)} ·{" "}
                        {update.within_estimate
                          ? "Estimated recovery through"
                          : "Follow up · Estimate ended"}{" "}
                        {formatDate(update.expected_end)}
                      </p>
                    </div>
                    <a
                      className="back-link"
                      href={"#note-" + update.source_note_id}
                      aria-label={`Read recovery note for ${update.procedure}`}
                    >
                      Source note
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p>{data.narrative}</p>
          {data.source_note_ids.length > 0 && (
            <div className="source-notes">
              <span>Source notes</span>
              {data.source_note_ids.map((noteId) => (
                <a key={noteId} href={"#note-" + noteId}>
                  {numbers.has(noteId)
                    ? `#${numbers.get(noteId)}`
                    : "View note"}
                </a>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function PatientNotes({ id }: { id: string }) {
  const client = useQueryClient();
  const [content, setContent] = useState("");
  const [includeProcedure, setIncludeProcedure] = useState(false);
  const [procedureError, setProcedureError] = useState(false);
  const [selected, setSelected] = useState<Note | null>(null);
  const base = `/patients/${id}/notes`;
  const notes = useChartNotes(id);
  const noteCount = notes.data?.length ?? 0;
  const selectedIndex =
    notes.data?.findIndex((note) => note.id === selected?.id) ?? -1;

  // The timeline and sourced summary both depend on the same note mutations.
  function refresh() {
    return Promise.all([
      client.invalidateQueries({ queryKey: keys.notes(id) }),
      client.invalidateQueries({ queryKey: keys.summary(id) }),
    ]);
  }

  const add = useMutation({
    mutationFn: (note: NoteInput) =>
      request<Note>(base, { method: "POST", body: JSON.stringify(note) }),
    onSuccess: async () => {
      setContent("");
      setIncludeProcedure(false);
      setProcedureError(false);
      await refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (noteId: number) =>
      request<void>(base + "/" + noteId, { method: "DELETE" }),
    onSuccess: async () => {
      setSelected(null);
      await refresh();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim() || add.isPending) return;
    const note: NoteInput = {
      content: content.trim(),
      timestamp: new Date().toISOString(),
    };
    if (includeProcedure) {
      const form = new FormData(event.currentTarget);
      const procedure = String(form.get("recovery_procedure") ?? "").trim();
      if (!procedure) {
        setProcedureError(true);
        return;
      }
      note.recovery = {
        procedure,
        performed_on: String(form.get("recovery_date")),
        estimated_days: Number(form.get("recovery_days")) || null,
      };
    }
    setProcedureError(false);
    add.mutate(note);
  }

  return (
    <section className="panel notes-panel" aria-labelledby="notes-heading">
      <div className="panel-heading">
        <h2 id="notes-heading">
          <FileText size={21} aria-hidden="true" /> Clinical notes
        </h2>
        {notes.data && (
          <span className="note-count">
            {notes.data.length} {notes.data.length === 1 ? "note" : "notes"}
          </span>
        )}
      </div>
      <form className="note-form" onSubmit={submit}>
        <label htmlFor="note-content">New chart note</label>
        <textarea
          id="note-content"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          disabled={add.isPending}
          maxLength={4000}
          rows={3}
          required
          placeholder="Record a visit or follow-up…"
        />
        <label className="recovery-choice">
          <input
            type="checkbox"
            checked={includeProcedure}
            disabled={add.isPending}
            onChange={(event) => {
              setIncludeProcedure(event.target.checked);
              setProcedureError(false);
            }}
          />
          Add a procedure (optional)
        </label>
        {includeProcedure && <ProcedureFields disabled={add.isPending} />}
        {procedureError && (
          <p className="field-error" role="alert">
            Enter a procedure name.
          </p>
        )}
        {add.error && <ErrorState error={add.error} />}
        <div className="note-form-footer">
          <span role="status">
            {add.isSuccess && !content ? "Note saved." : ""}
          </span>
          <button
            className="button primary"
            disabled={!content.trim() || add.isPending}
          >
            <Plus size={17} />
            {add.isPending ? "Saving…" : "Add note"}
          </button>
        </div>
      </form>
      {notes.isPending && <Loading label="Loading notes" rows={2} />}
      {notes.error && (
        <ErrorState error={notes.error} retry={() => void notes.refetch()} />
      )}
      {notes.data?.length === 0 && (
        <div className="notes-empty">
          No notes yet. The first note will appear here.
        </div>
      )}
      {notes.data && notes.data.length > 0 && (
        <ol className="note-list">
          {notes.data.map((note, index) => (
            <li key={note.id} id={"note-" + note.id} tabIndex={-1}>
              <div>
                <strong>Note #{noteCount - index}</strong>
                <time dateTime={note.timestamp}>
                  {formatTimestamp(note.timestamp)}
                </time>
                <button
                  className="icon-button"
                  aria-label={"Delete note " + (noteCount - index)}
                  onClick={() => {
                    remove.reset();
                    setSelected(note);
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <p>{note.content}</p>
              {note.recovery && (
                <p className="note-recovery">
                  {note.recovery.procedure} ·{" "}
                  {formatDate(note.recovery.performed_on)}
                  {note.recovery.estimated_days != null &&
                    ` · ${note.recovery.estimated_days}-day recovery estimate`}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
      {selected && (
        <Dialog
          title={
            selectedIndex < 0
              ? "Delete note?"
              : `Delete note #${noteCount - selectedIndex}?`
          }
          onClose={() => {
            if (!remove.isPending) setSelected(null);
          }}
        >
          <p>
            The note will be removed from the chart and the generated summary.
          </p>
          {remove.error && <ErrorState error={remove.error} />}
          <div className="dialog-actions">
            <button
              className="button"
              disabled={remove.isPending}
              onClick={() => setSelected(null)}
            >
              Cancel
            </button>
            <button
              className="button danger"
              disabled={remove.isPending}
              onClick={() => remove.mutate(selected.id)}
            >
              {remove.isPending ? "Deleting…" : "Delete note"}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
