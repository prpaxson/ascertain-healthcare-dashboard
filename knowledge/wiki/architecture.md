# Architecture

The browser uses a same-origin `/api` prefix. Vite proxies it during development. Nginx serves the production frontend, rewrites the API prefix, and serves the SPA for deep links. FastAPI validates input and accesses PostgreSQL through a connection pool.

## Backend modules

[The application](../../backend/main.py) configures middleware and mounts the routers. [Patients](../../backend/patients.py) owns profile writes, directory queries, and scheduling counts. [Notes](../../backend/notes.py) owns chart-scoped note writes and reads. [Summaries](../../backend/summaries.py) assembles chart evidence in a read-only snapshot. The modules share request-scoped transactions and a patient lookup. Each workflow can evolve behind its existing API routes.

## Decisions

- **Bound list work.** The UI requests eight records by default. The overview independently fetches five upcoming appointments and five recent visits. The API caps page size at 100, uses an ID tie-breaker, and reads list rows and counts in one repeatable-read snapshot. Search matches literal substrings across name and email or a chart ID. Blood type and visit dates combine with search and status. Large pages mount a visible window of memoized rows. Substring indexing and keyset pagination can be introduced when scale justifies them.
- **Keep four state owners.** Router state owns shareable filters, TanStack Query owns server state, DOM forms own unsaved values, and PostgreSQL owns persisted data.
- **Synthesize from chart evidence.** The summary uses the latest three notes, presented oldest first, with excerpts capped at 300 characters. The response returns their IDs. Date-based metrics, profile date validation, age calculations, demo seeding, and displayed note timestamps use UTC. Estimated procedure follow-up uses date arithmetic across the complete tagged note history. The latest entry for a normalized procedure and date determines the estimate. The summary keeps the procedure visible for one calendar month after the estimate ends. Visible note numbers count from the oldest note within the chart. Links keep stable note IDs. Inputs stay local.
- **Initialize once.** An advisory lock serializes schema creation, and the seed marker keeps restarts from reintroducing deleted demo records. Patient deletion cascades to notes. Mutations commit before a successful HTTP response.

Alembic manages schema evolution. The baseline can initialize or adopt the original schema. Later revisions add filters, scheduling, and optional recovery information. The one-shot bootstrap owns migrations and fixture updates. The running API receives only restricted database credentials. An address can be stored as structured components beside its formatted display text. Legacy text-only clients can continue reading and editing addresses. Only local synthetic fixtures supply address suggestions. Route-template logging records timings without logging chart IDs or search and note contents. Production use requires access control and an audit and retention model.

## Growth path

The current Compose API runs one Uvicorn process with a PostgreSQL pool capped at eight connections. The load test covers 250 synthetic patients and eight concurrent clients. Before adding workers or replicas, measure API latency, database execution time, and pool wait time. Set a connection budget across all workers. The directory already bounds response size, and stable ordering gives it a straightforward path to cursor pagination if offset scans grow expensive.

| Product growth | Next change |
| --- | --- |
| Multiple user types | Resolve an authenticated clinic and role at the API boundary, then check chart access on each operation. Add role and clinic-isolation tests with access auditing. |
| Complex workflows | Model the first real workflow as explicit state transitions, such as referral review, with transactionally recorded history. Move slow integration work into a job queue when a real workflow needs it. |
| Real-time worklists | Record committed changes in a PostgreSQL outbox. Deliver authorized clinic-scoped events over server-sent events to invalidate the relevant TanStack Query keys. Keep the existing query path as a fallback. |

See [requirements](requirements.md), [frontend design](frontend-design.md), and [verification](verification.md).
