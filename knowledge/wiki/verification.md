# Verification

Verified on December 30, 2026 against the local FastAPI and PostgreSQL 17 stack.

| Check | Result |
| --- | --- |
| React production build and ESLint | Passed |
| [API smoke script](../../scripts/smoke.py) | Passed health, pagination, status filtering, literal search, patient create/edit/delete, note create/list/delete, summary refresh, and 404/422 responses |
| [Repeatable scale test](../../scripts/scale.py) | Passed with 250 temporary patients. Verified eight-record pages, the 100-record page-size cap, stable sorting, status filtering, empty and out-of-range pages, and 128 search requests across eight concurrent clients. First local run measured p95 at 17.9 ms. All fixtures were removed. |
| [API edge-case test](../../scripts/edge_cases.py) | Passed invalid filter, sort and page inputs, patient and note validation, failed-update preservation, missing records, empty summaries, note ownership, and summary ordering. |
| [Playwright](../../frontend/tests/registry.spec.ts) | Passed slow and stale search, network failure and retry, empty search, client validation and server errors, form data preservation, and real 375px deep links, keyboard navigation, and 404s. |
| Chrome workflow | Passed directory pagination, search, keyboard chart navigation, chart creation/editing, note creation/deletion, summary refresh, and test-patient deletion |
| 375px viewport | Directory, chart, and form fit without horizontal overflow. The overview’s follow-up link opened the filtered directory and returned five matching charts. |
| Accessibility | Checked keyboard entry to a chart, labels and selected state in the accessibility tree, visible focus styling, and 17 text and control contrast pairs against the applicable AA thresholds. |
| Wiki lint | Relative Markdown links resolved. |

Docker Compose validated the configuration, built the frontend and API images, and started all three services on Colima. The smoke script also passed through Nginx at `http://127.0.0.1:5173/api`, and Chrome loaded a patient chart through a direct SPA URL.

The stretch-goal pass verified five FastAPI unit tests, four React component tests, and six browser tests. The deployed build split the directory, chart, and chart form into separate chunks. The browser suite traversed a 75-record virtual page while fewer than 30 rows were mounted, and tested theme persistence and combined filters. A fresh database reached revision `0002_patient_filters` with 20 patients. The existing volume preserved the patient and note responses, and the new index revision rolled back and forward on the isolated test volume. The latest 250-patient run passed 128 concurrent search requests at 27.1 ms p95 on local Docker.

The desktop light and 375px dark filter layouts passed visual review. Twenty contrast pairs passed their thresholds in each theme. The workflow YAML parsed locally, and the release script produced an archive containing both app images. A hosted GitHub Actions run and external image publication remain pending.

## Scheduling, recovery, and database access

Passed seven FastAPI unit tests, four React component tests, and eight browser tests. A fresh and an existing Compose database reached Alembic revision `0004_recovery_updates`. The fresh seed produced 21 patients and one documented recovery. The reviewer flow found the older recovery as Note #1 at 375px. Filters aligned with search and sort on desktop and with sort at 375px, without horizontal overflow.

The [security integration checks](../../scripts/security_checks.py) confirmed safe literal input handling, appointment sorting, no-store headers, and the proxy request-size limit. The [database role check](../../backend/verify_runtime_access.py) confirmed the API runs without ownership of application tables or schema creation rights. The [API edge-case suite](../../scripts/edge_cases.py) verified that an older recovery survives the recent-note cutoff, a newer resolved status closes it, and deleting the resolution restores the prior recorded status. The 250-patient load check completed 128 searches across eight concurrent clients at 46.2 ms p95 locally. The release check found all three images in the archive.

A fresh Compose install returned Bobby Tables O’Neil first among the eight appointment-sorted records. The updated stack passed all nine browser tests, including his visibility on the overview and default directory page.

The dashboard refresh added matched filter-control sizes, clinician filtering, both age sort directions, and appointment and visit metrics. Procedure estimates show a separate follow-up period for one calendar month after the estimated end date. The latest Compose run passed 10 browser tests, including equal filter-control heights, both age orders, and persistence of an optional middle name and an address chosen from local suggestions. API checks confirmed the three counts increase for a patient scheduled and seen today, procedure estimates age out, and legacy address edits retain or clear structured values correctly.

The review reset recreated the active database from the baseline schema and later migrations. The shared, first-install seed produced 21 patients and put Bobby first in the appointment worklist. The API, security, and 10 browser checks passed on the rebuilt stack.

## GitHub handoff check

A clean export of the staged application files built and launched from the documented Compose setup. Smoke, API edge cases, security regressions, the runtime database-role check, the 250-patient concurrent load check, and all 10 browser tests passed. FastAPI unit tests, React component tests, ESLint, and the production frontend build also passed locally. The staged file audit excluded development caches, database volumes, local Docker configuration, and environment overrides. It checked relative Markdown links and common credential patterns. The hosted GitHub Actions workflow also passed after publication.

An isolated fresh Compose database reached revision `0006_contact_details` with 20 patients, 14 notes, and one Bobby Tables record. A second migration-service run preserved those counts. [GitHub Actions](../../.github/workflows/verify.yml) checks the required 15–20 patient range and verifies that running startup again preserves patient and note counts.

## Standalone setup and API boundaries

A clean checkout installed under Python 3.14 and Node 24. FastAPI migrated and seeded a fresh loopback PostgreSQL 17 database. The Vite proxy reached the API, all eight API unit tests and four frontend component tests passed, and all 10 browser cases passed against that native stack. The API smoke and edge-case suites and the 250-patient concurrent search check passed. The age-sort browser check also passed three repeated runs after it was updated to wait for the filtered response.

The OpenAPI document matched before and after the router split. The README's packaging command built and archived all three container images. The [demo assets](frontend-design.md) show the synthetic worklist and the source-linked chart summary.

See [frontend design](frontend-design.md) and the [development log](log.md).
