import { ArrowUpRight, CalendarDays } from "lucide-react";
import { memo, type ReactNode, type Ref } from "react";
import { Link, useLocation } from "react-router-dom";
import type { Patient } from "./api";
import {
  Avatar,
  formatAppointment,
  formatDate,
  patientName,
  recordId,
  StatusPill,
} from "./ui";

type RowView = "directory" | "upcoming" | "recent";

// Virtual scrolling changes the row window frequently; stable rows reuse their render.
export const PatientRow = memo(function PatientRow({
  patient,
  from,
  view = "directory",
  index,
  measure,
}: {
  patient: Patient;
  from: string;
  view?: RowView;
  index?: number;
  measure?: Ref<HTMLTableRowElement>;
}) {
  return (
    <tr
      ref={measure}
      data-index={index}
      aria-rowindex={index === undefined ? undefined : index + 2}
    >
      <td className="identity">
        <Link to={"/patients/" + patient.id} state={{ from }}>
          <Avatar patient={patient} />
          <span>
            <strong>{patientName(patient)}</strong>
            <small>{recordId(patient.id)}</small>
          </span>
        </Link>
      </td>
      <td className="age">
        <span className="mobile-label">Age </span>
        {patient.age}
        <span className="mobile-label"> yrs</span>
      </td>
      {view !== "upcoming" && (
        <td className="visit">
          <CalendarDays size={15} aria-hidden="true" />{" "}
          {formatDate(patient.last_visit)}
        </td>
      )}
      {view !== "recent" && (
        <td className="appointment">
          <span className="mobile-label">Next: </span>
          {formatAppointment(patient.next_appointment)}
          {patient.primary_care_clinician && (
            <small>{patient.primary_care_clinician}</small>
          )}
        </td>
      )}
      <td className="patient-status">
        <StatusPill status={patient.status} />
      </td>
      <td className="visit-arrow" aria-hidden="true">
        <ArrowUpRight size={17} />
      </td>
    </tr>
  );
});

export function PatientTable({
  children,
  count,
  view = "directory",
}: {
  children: ReactNode;
  count?: number;
  view?: RowView;
}) {
  return (
    <table
      className={"patient-table patient-table-" + view}
      aria-rowcount={count === undefined ? undefined : count + 1}
    >
      <thead>
        <tr>
          <th scope="col">Patient</th>
          <th scope="col">Age</th>
          {view !== "upcoming" && <th scope="col">Last visit</th>}
          {view !== "recent" && <th scope="col">Next appointment</th>}
          <th scope="col">Status</th>
          <th scope="col">
            <span className="sr-only">Open chart</span>
          </th>
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

export function PatientList({
  rows,
  empty,
  view = "directory",
}: {
  rows: Patient[];
  empty: ReactNode;
  view?: RowView;
}) {
  const location = useLocation();
  const from = location.pathname + location.search;
  if (!rows.length) return empty;
  return (
    <PatientTable view={view}>
      {rows.map((patient) => (
        <PatientRow
          key={patient.id}
          patient={patient}
          from={from}
          view={view}
        />
      ))}
    </PatientTable>
  );
}
