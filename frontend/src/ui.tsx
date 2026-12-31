import { AlertCircle, ArrowLeft, Ellipsis, Files, X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { statuses, type Patient, type Status } from "./api";

export function StatusPill({ status }: { status: Status }) {
  return (
    <span className={"status " + status}>
      <i aria-hidden="true" />
      {statuses[status]}
    </span>
  );
}

export function nameOnFile(patient: Patient) {
  return [patient.first_name, patient.middle_name, patient.last_name]
    .filter(Boolean)
    .join(" ");
}

export function patientName(patient: Patient) {
  const preferred = patient.preferred_name
    ? `"${patient.preferred_name}"`
    : null;
  return [patient.first_name, preferred, patient.middle_name, patient.last_name]
    .filter(Boolean)
    .join(" ");
}

export function Avatar({
  patient,
  large = false,
}: {
  patient: Patient;
  large?: boolean;
}) {
  const names = (patient.preferred_name || nameOnFile(patient)).split(/\s+/);
  const initials =
    names.length > 1 ? [names[0], names[names.length - 1]] : names;
  return (
    <span
      aria-hidden="true"
      className={
        "avatar avatar-" + (patient.id % 4) + (large ? " avatar-large" : "")
      }
    >
      {initials.map((name) => Array.from(name)[0]).join("")}
    </span>
  );
}

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDate(value: string | null) {
  if (!value) return "No visit recorded";
  const date = new Date(value.length === 10 ? value + "T12:00:00Z" : value);
  return dateFormat.format(date);
}

export function formatAppointment(value: string | null) {
  if (!value) return "Not scheduled";
  const today = new Date().toISOString().slice(0, 10);
  return formatDate(value) + (value < today ? " · Past" : "");
}

export function formatTimestamp(value: string) {
  const timestamp = new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
  return timestamp + " UTC";
}

export function recordId(id: number) {
  return "PT-" + String(id).padStart(4, "0");
}

export function ErrorState({
  error,
  retry,
}: {
  error: Error;
  retry?: () => void;
}) {
  return (
    <div className="error" role="alert">
      <AlertCircle size={18} aria-hidden="true" />
      <span>{error.message}</span>
      {retry && (
        <button className="button small" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="empty">
      <Files size={25} aria-hidden="true" />
      <h3>{title}</h3>
      <div>{children}</div>
    </div>
  );
}

export function Loading({
  label = "Loading patient records",
  rows = 4,
}: {
  label?: string;
  rows?: number;
}) {
  return (
    <div className="skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} aria-hidden="true" />
      ))}
    </div>
  );
}

export function BackLink() {
  const location = useLocation();
  const from: unknown = location.state?.from;
  const target =
    typeof from === "string" && /^\/patients(?:\?|$)/.test(from)
      ? from
      : "/patients";
  return (
    <Link className="back-link" to={target}>
      <ArrowLeft size={16} aria-hidden="true" /> Patient directory
    </Link>
  );
}

export function Dialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="dialog-title">
        <h2>{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Overflow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <details className="overflow">
      <summary aria-label={label} className="icon-button">
        <Ellipsis size={21} aria-hidden="true" />
      </summary>
      <div>{children}</div>
    </details>
  );
}

export function NotFound({ patient = false }: { patient?: boolean }) {
  return (
    <section className="panel">
      <EmptyState
        title={patient ? "Patient record not found" : "Page not found"}
      >
        <p>
          {patient
            ? "The record may have been deleted."
            : "This page may have moved or the address may be incorrect."}
        </p>
        <Link to="/patients" className="button primary">
          Open patient directory
        </Link>
      </EmptyState>
    </section>
  );
}
