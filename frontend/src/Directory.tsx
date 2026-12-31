import {
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Search,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { bloodTypes, keys, request, statuses } from "./api";
import { AdvancedFilters, type AdvancedValues } from "./AdvancedFilters";
import { PatientList } from "./PatientRows";
import { statusList, usePatients } from "./patients";
import { EmptyState, ErrorState, Loading } from "./ui";
import { VirtualPatientList } from "./VirtualPatientList";

const pageSizes = [8, 25, 100];
function isoDate(value: string | null) {
  if (
    !value ||
    !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) ||
    value.startsWith("0000")
  )
    return "";
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? value
    : "";
}

const sorts = {
  appointment: "Next appointment",
  name: "Name A–Z",
  name_desc: "Name Z–A",
  visit: "Last visit",
  age: "Age, oldest first",
  age_asc: "Age, youngest first",
};

export function Directory() {
  const [params, setParams] = useSearchParams();
  const pageSize =
    pageSizes.find((size) => String(size) === params.get("size")) ??
    pageSizes[0];
  const filters: AdvancedValues = {
    blood_type:
      bloodTypes.find((type) => type === params.get("blood_type")) ?? "",
    clinician: (params.get("clinician") ?? "").slice(0, 100),
    visit_from: isoDate(params.get("visit_from")),
    visit_to: isoDate(params.get("visit_to")),
  };
  const q = (params.get("q") ?? "").slice(0, 100);
  const activeFilters = Boolean(q || Object.values(filters).some(Boolean));
  const selected = params.get("status");
  const status = statusList.find((name) => name === selected) ?? "";
  const order = params.get("sort") ?? "";
  const sort = Object.hasOwn(sorts, order) ? order : "appointment";
  const rawPage = Number(params.get("page"));
  const page = Number.isInteger(rawPage)
    ? Math.min(Math.max(rawPage, 1), 10_000_000)
    : 1;
  const [search, setSearch] = useState(q);

  // Debounce the request while the URL and input stay responsive.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(q), 250);
    return () => window.clearTimeout(timer);
  }, [q]);

  function change(field: string, value: string) {
    // Read the latest browser URL even when React is still rendering the last update.
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(field, value);
    else next.delete(field);
    if (field !== "page") next.delete("page");
    setParams(next, { replace: field === "q" });
  }

  function applyFilters(values: AdvancedValues) {
    const next = new URLSearchParams(window.location.search);
    for (const [field, value] of Object.entries(values)) {
      if (value) next.set(field, value);
      else next.delete(field);
    }
    next.delete("page");
    setParams(next);
  }

  const queryParams = new URLSearchParams({
    q: search.trim(),
    page: String(page),
    page_size: String(pageSize),
    sort,
    ...(status && { status }),
  });
  for (const [field, value] of Object.entries(filters)) {
    if (value) queryParams.set(field, value);
  }
  const query = usePatients(queryParams);
  const clinicianQuery = useQuery({
    queryKey: [...keys.list, "clinicians"],
    queryFn: ({ signal }) => request<string[]>("/clinicians", { signal }),
  });
  const total = query.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const isFiltering = q !== search || query.isPlaceholderData;
  const counts = query.data?.counts;

  return (
    <div className="page">
      <header className="page-heading">
        <h1>Patient directory</h1>
        <p>Find a patient, review their chart, or update their record.</p>
      </header>
      <section
        className="panel directory"
        aria-label="Patient records"
        aria-busy={query.isFetching || isFiltering}
      >
        <div className="directory-tools">
          <div
            className="filter-tabs"
            role="group"
            aria-label="Filter by status"
          >
            {(["", ...statusList] as const).map((name) => (
              <button
                className="filter-tab"
                key={name}
                aria-pressed={status === name}
                onClick={() => change("status", name)}
              >
                {name ? statuses[name] : "All patients"}
                {counts && (
                  <span>
                    {" "}
                    {name
                      ? counts[name]
                      : Object.values(counts).reduce(
                          (sum, value) => sum + value,
                          0,
                        )}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="search-row">
            <div className="search">
              <Search size={18} aria-hidden="true" />
              <input
                aria-label="Search patients"
                type="search"
                placeholder="Patient, clinician, or ID"
                maxLength={100}
                value={q}
                onChange={(event) => change("q", event.target.value)}
              />
              {q && (
                <button
                  className="icon-button"
                  aria-label="Clear search"
                  onClick={() => change("q", "")}
                >
                  <X size={16} />
                </button>
              )}
            </div>
            <label className="sort">
              <ArrowDownUp size={16} aria-hidden="true" />
              <span className="sr-only">Sort patients</span>
              <select
                value={sort}
                onChange={(event) => change("sort", event.target.value)}
              >
                {Object.entries(sorts).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
            <AdvancedFilters
              values={filters}
              onApply={applyFilters}
              clinicians={clinicianQuery.data}
            />
          </div>
        </div>
        {query.isPending && <Loading />}
        {query.error && (
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        )}
        {query.data &&
          (query.data.items.length >= 25 ? (
            <VirtualPatientList
              key={queryParams.toString()}
              rows={query.data.items}
            />
          ) : (
            <PatientList
              rows={query.data.items}
              empty={
                <EmptyState
                  title={total ? "This page is empty" : "No patients found"}
                >
                  {total > 0 ? (
                    <button
                      className="button"
                      onClick={() => change("page", String(pages))}
                    >
                      Go to last page
                    </button>
                  ) : activeFilters || status ? (
                    <>
                      <p>Try a different search or reset the filters.</p>
                      <button
                        className="button"
                        onClick={() =>
                          setParams({ sort, size: String(pageSize) })
                        }
                      >
                        Clear filters
                      </button>
                    </>
                  ) : (
                    <>
                      <p>Add a chart to get the registry started.</p>
                      <Link className="button primary" to="/patients/new">
                        New patient
                      </Link>
                    </>
                  )}
                </EmptyState>
              }
            />
          ))}
        {total > 0 && (
          <footer className="pagination">
            <span aria-live="polite">
              {page <= pages
                ? `Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total}`
                : `${total} patients`}
            </span>
            <div>
              <label className="rows-control">
                Rows{" "}
                <select
                  aria-label="Rows per page"
                  value={pageSize}
                  onChange={(event) => change("size", event.target.value)}
                >
                  {pageSizes.map((size) => (
                    <option key={size}>{size}</option>
                  ))}
                </select>
              </label>
              <button
                className="icon-button"
                aria-label="Previous page"
                disabled={page === 1 || isFiltering}
                onClick={() => change("page", String(page - 1))}
              >
                <ArrowLeft size={17} />
              </button>
              <span>
                {page} / {pages}
              </span>
              <button
                className="icon-button"
                aria-label="Next page"
                disabled={page >= pages || isFiltering}
                onClick={() => change("page", String(page + 1))}
              >
                <ArrowRight size={17} />
              </button>
            </div>
          </footer>
        )}
      </section>
    </div>
  );
}
