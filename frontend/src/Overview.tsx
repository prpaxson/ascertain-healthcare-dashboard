import { ArrowRight, ArrowUpRight, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { keys, request, statuses, type OverviewCounts } from "./api";
import { PatientList } from "./PatientRows";
import { statusList, usePatients } from "./patients";
import { EmptyState, ErrorState, Loading } from "./ui";

export function Overview() {
  const query = usePatients(
    new URLSearchParams({ page_size: "5", sort: "visit" }),
  );
  const schedule = usePatients(
    new URLSearchParams({
      page_size: "5",
      sort: "appointment",
      upcoming: "true",
    }),
  );
  const metrics = useQuery({
    queryKey: [...keys.list, "overview"],
    queryFn: ({ signal }) => request<OverviewCounts>("/overview", { signal }),
  });
  const counts = query.data?.counts ?? schedule.data?.counts;
  const total = counts
    ? Object.values(counts).reduce((sum, value) => sum + value, 0)
    : 0;

  return (
    <div className="page">
      <section className="overview-hero" aria-labelledby="overview-title">
        <div className="hero-copy">
          <h1 id="overview-title">Patient overview</h1>
          <p>
            See who’s being seen next and pick up where the last visit left off.
          </p>
          <Link className="button primary" to="/patients">
            <Users size={17} /> Open patient directory <ArrowRight size={17} />
          </Link>
        </div>
        <div className="registry-summary">
          <div className="registry-total">
            <span>Patients on file</span>
            <strong>{counts ? total : "—"}</strong>
          </div>
          {counts && total > 0 && (
            <div className="status-bar" aria-hidden="true">
              {statusList.map((status) => (
                <span
                  key={status}
                  className={status}
                  style={{ flexGrow: counts[status] }}
                />
              ))}
            </div>
          )}
          <dl
            className="overview-metrics"
            aria-label="Appointment and visit counts"
          >
            <div>
              <dt>Scheduled today</dt>
              <dd>{metrics.data?.scheduled_today ?? "—"}</dd>
            </div>
            <div>
              <dt>Scheduled this week</dt>
              <dd>{metrics.data?.scheduled_this_week ?? "—"}</dd>
            </div>
            <div>
              <dt>Seen this month</dt>
              <dd>{metrics.data?.seen_this_month ?? "—"}</dd>
            </div>
          </dl>
          {metrics.error && (
            <ErrorState
              error={metrics.error}
              retry={() => void metrics.refetch()}
            />
          )}
          <ul className="status-legend" aria-label="Patients by status">
            {statusList.map((status) => (
              <li key={status}>
                <Link to={"/patients?status=" + status}>
                  <i className={status} aria-hidden="true" />
                  <span>{statuses[status]}</span>
                  <strong>{counts?.[status] ?? "—"}</strong>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="panel" aria-labelledby="upcoming-heading">
        <div className="panel-heading">
          <div>
            <h2 id="upcoming-heading">Upcoming appointments</h2>
            <p>Patients ordered by their next scheduled date.</p>
          </div>
          <Link className="button" to="/patients?sort=appointment">
            Open worklist <ArrowUpRight size={16} />
          </Link>
        </div>
        {schedule.isPending && (
          <Loading label="Loading upcoming appointments" />
        )}
        {schedule.error && (
          <ErrorState
            error={schedule.error}
            retry={() => void schedule.refetch()}
          />
        )}
        {schedule.data && (
          <PatientList
            view="upcoming"
            rows={schedule.data.items}
            empty={
              <EmptyState title="No upcoming appointments">
                <p>Add a next appointment from a patient’s chart.</p>
              </EmptyState>
            }
          />
        )}
      </section>
      <section className="panel" aria-labelledby="recent-heading">
        <div className="panel-heading">
          <div>
            <h2 id="recent-heading">Recent visits</h2>
            <p>Patient charts ordered by last recorded visit.</p>
          </div>
          <Link className="button" to="/patients?sort=visit">
            All patients <ArrowUpRight size={16} />
          </Link>
        </div>
        {query.isPending && <Loading />}
        {query.error && (
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        )}
        {query.data && (
          <PatientList
            view="recent"
            rows={query.data.items.filter((patient) => patient.last_visit)}
            empty={
              <EmptyState title="No visits recorded">
                <p>
                  Add a last visit date to a patient’s chart to see it here.
                </p>
              </EmptyState>
            }
          />
        )}
      </section>
    </div>
  );
}
