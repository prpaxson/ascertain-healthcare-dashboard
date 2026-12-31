# Development log

## 2026-12-30 · Ingest · Assignment and visual reference

Read the linked take-home brief and recorded its requirements, along with the public brand reference and the user's request for a project wiki. See the [source register](../raw/2026-12-30-source-register.md).

## 2026-12-30 · Decisions · Build the patient registry

Chose a PostgreSQL-backed queue and chart workflow, a deterministic summary with note links, and a responsive clinical worklist. Recorded [architecture](architecture.md) and [design](frontend-design.md) as development progressed.

## 2026-12-30 · Verify · Patient workflows and layout

Checked CRUD, notes, and summary updates in Chrome and through the FastAPI smoke script. Verified pagination with a 105-patient temporary cohort. Restored the synthetic-data indicator on narrow screens after the design critique and confirmed the follow-up filter and 375px layout.

## 2026-12-30 · Lint · Audit wiki and packaging claims

Checked wiki links and matched written claims to the observed [verification](verification.md) results. Recorded Docker runtime verification as outstanding.

## 2026-12-30 · Verify · Docker Compose

Installed the Docker CLI, Compose, Buildx, and Colima. Built the images, waited for the containers to become ready, and verified the API through the Nginx proxy. The direct chart check surfaced a date mismatch between browser-local note times and UTC summary dates. Aligned both displays on UTC.

## 2026-12-30 · Verify · Repeatable edge and scale tests

Converted the one-off cohort check into a parameterized HTTP test and added API and browser edge-case suites. See the [coverage and observed results](verification.md).

## 2026-12-30 · Decisions and verification · Stretch scope

Added route chunks, virtual rows, advanced filters, theme switching, route-template logging, migrations, focused tests, and local release packaging. Recorded the [reviewer walkthrough](reviewer-guide.md), checked upgrade and fresh database paths, and reran the browser and load suites.

## 2026-12-30 · Decisions and verification · Scheduling and documented recovery

Added the appointment worklist, preferred names and primary care metadata, optional recovery updates, and chronological note labels. Separated Compose migration and runtime database access. Verified the existing upgrade, fresh seed, role privileges, defensive regressions, browser interactions, and release archive.

## 2026-12-30 · Verify · GitHub handoff

Checked the core take-home requirements against the application and tested a clean Git export. Documented a growth path for role-based access, workflows, and real-time updates.

## 2026-12-30 · Verify · Submission walkthrough

Captured the worklist and mobile chart from a fresh native stack, then verified the README setup, API contract, browser suite, and release archive. Split the backend into patient, note, and summary modules and aligned calendar-date handling with the database's UTC convention. Updated how names are displayed on the worklist and chart, then checked long names at 375 px.
