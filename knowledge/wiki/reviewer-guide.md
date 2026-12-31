# Reviewer guide

## Time spent

I spent about 3 hours on the take-home total.

## Start with one chart

Start with **Upcoming appointments** to see today’s worklist. Bobby Tables O’Neil is due first on the fresh synthetic schedule. The directory also defaults to appointment order so his chart is on the first page. Open Amelia Bennett’s chart and follow the **Source note** underneath her documented recovery. That note predates the three excerpts below it.

The [summary endpoint](../../backend/summaries.py) reads the patient and up to three latest notes in one PostgreSQL snapshot. It selects notes by timestamp and ID so ties resolve consistently, then presents them from earliest to latest. It normalizes whitespace and caps each excerpt at about 300 characters. The response includes the source note IDs, and the [chart](../../frontend/src/Chart.tsx) turns them into links. With no notes, the response explicitly says the chart has none.

The brief allowed a template or an LLM. I chose the template because the review workflow needs an inspectable connection between each sentence and the underlying record. It runs locally, returns consistent output for the same records, and keeps demo setup independent of model credentials. Recovery follows a second path. Staff can optionally record a procedure, its date, and an estimated duration on a note. The summary searches the whole chart and keeps the procedure visible through the estimate and one calendar month afterward. During that extra month, it shows when the estimate ended so the clinician can follow up. An elapsed estimate does not establish recovery. Ordinary notes still need only text, and procedures with no estimate remain in the note timeline. The demo groups entries by normalized procedure name and date. An EHR integration should use a stable procedure identifier.

## When free text needs automation

Prefer structured procedure data from the source record when available. For legacy narrative notes, a clinical NLP pipeline can combine terminology mapping, section detection, and contextual rules for negation or uncertainty. A hybrid could also propose an extraction with a cited span in an approved environment. A reviewer would confirm or correct the proposal before the summary uses it. A procedure mention alone does not establish that it happened or that recovery is ongoing. [HL7 Procedure](https://hl7.org/fhir/R4B/procedure-definitions.html) · [medspaCy paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC8861690/)

## Follow a directory request

1. The [directory](../../frontend/src/Directory.tsx) stores search, filters, sort, and page in the URL so a worklist can be shared or reopened.
2. [TanStack Query](../../frontend/src/patients.ts) caches the response for that filter set. The input updates immediately, the query waits for a short pause, and Fetch can cancel a superseded request. After a write, the chart invalidates affected queries so the list, notes, and summary update.
3. [The patient routes](../../backend/patients.py) validate request types and bounds, then query PostgreSQL with bound filter values. An ID tie-breaker keeps ordering stable when names, dates, or ages match. One repeatable-read transaction keeps the rows and counts consistent with each other.
4. The directory still pages on the server. When a page contains at least 25 patients, [TanStack Virtual](../../frontend/src/VirtualPatientList.tsx) mounts the viewport and nearby rows. Keyboard Tab mounts and focuses the next chart when it falls outside that window. [Memoized rows](../../frontend/src/PatientRows.tsx) reduce repeat rendering while the list scrolls.

Offset pagination makes the small registry easy to navigate directly by page. For a much larger registry with frequent inserts, I’d benchmark indexed substring search and cursor pagination first.

## Technology choices

| Choice | Why it fits this exercise |
| --- | --- |
| React and TypeScript | Typed patient and note shapes make it easier to trace values through the directory, chart, and forms. |
| Vite and React Router | Vite provides a small development setup. Router locations hold worklist state, and the directory, chart, and forms are separate route chunks. |
| TanStack Query | Caching, cancellation, and targeted invalidation match the lifecycle of remote chart data. Local component state handles unfinished form input. |
| FastAPI and Pydantic | Request validation, typed response models, and OpenAPI documentation are available at the API boundary. |
| PostgreSQL and Psycopg | PostgreSQL supports note ownership through a foreign key, stable indexed sorts, and a consistent snapshot for each page. Psycopg keeps SQL and transaction scope visible. |
| Alembic | Versioned migrations make both a fresh install and an upgrade of an existing demo database repeatable. The baseline adopts the earlier schema and the second revision adds a filter index. |
| Docker Compose and Nginx | One command starts the app and database. The web server serves the React routes and forwards API calls through the same browser origin. |

## Verify the tradeoffs

[Verification](verification.md) links to the unit, integration, browser, and scale checks. The load test creates a unique synthetic cohort, checks every page for missing or repeated records, measures concurrent searches, then removes its fixtures. The release workflow gates Docker packaging on those checks.

See [architecture](architecture.md) for deployment limits and [frontend design](frontend-design.md) for the visual and interaction decisions.
