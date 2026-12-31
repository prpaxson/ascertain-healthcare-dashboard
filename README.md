# Patient Registry

A patient-management dashboard for Ascertain’s Forward Deployed Engineer take-home. The overview shows upcoming appointments, the patient status mix, and recent visits. The directory supports searchable, sortable, paginated records. Each chart has a profile, timestamped notes, and a summary linked to the notes it draws from. For a code-first tour, start with the [reviewer guide](knowledge/wiki/reviewer-guide.md).

## Run with Docker Compose

With Docker and the Compose plugin running, use the repository root:

```sh
cp .env.example .env
docker compose up --build --detach --wait
```

Stop the stack with `docker compose down`. The named volume retains chart changes.

- Dashboard at [localhost:5173](http://localhost:5173)
- API and Swagger UI at [localhost:8000/docs](http://localhost:8000/docs)
- Liveness at [localhost:8000/health](http://localhost:8000/health)

Change ports in `.env` if the defaults are occupied. When changing the demo database password, change the password in both `POSTGRES_PASSWORD` and `DATABASE_URL`, URL-encoding it in the latter as necessary. The named database volume preserves changes across restarts. The one-shot migration service applies Alembic, starting from `backend/schema.sql` on a fresh database. The shared list in `backend/seed.py` loads 20 synthetic patients on first startup. The API then connects using a separate limited login. To change the runtime password, update `APP_DATABASE_PASSWORD` and `APP_DATABASE_URL` together. Set `SEED_DEMO_DATA=false` before first startup to begin with an empty registry.

## Demo walkthrough

[Watch the 21-second demo (MP4)](knowledge/wiki/assets/walkthrough.mp4) · [View the mobile chart](knowledge/wiki/assets/chart-mobile.png)

![Patient overview with 20 synthetic patients, appointment counts, and the upcoming worklist](knowledge/wiki/assets/overview.png)

1. Use the overview to see appointments scheduled today and this week, and patients with a recorded visit this month. Open **Upcoming appointments** to see the next patients. Select **Open worklist** to see the full directory sorted by appointment, or select **Needs follow-up** to see that cohort.
2. Use **Filters** to combine a primary care clinician, blood type, and last-visit dates. Age can be sorted in either direction. Search by name, email, or a chart ID such as `PT-0001`. Select **100** rows per page to try the scroll window when a page has at least 25 charts.
3. Open Amelia Bennett’s chart and follow the older recovery evidence from **Chart summary**. Add a routine note, or use **Add a procedure** to record its date and an optional recovery estimate.
4. Create a synthetic patient with an optional middle name and a structured address. Names display in the order `First "Preferred" Middle Last`, with optional parts omitted when blank. Typing **Juniper** shows local sample addresses that fill the address fields. Update the patient’s next appointment and primary care clinician from the chart form. **Bobby Tables O’Neil** is the first upcoming appointment on a fresh install and appears in the first eight directory rows, which default to next-appointment order. Patient deletion is available under the chart’s actions menu. Use the moon or sun in the header to switch themes.

## Local development

With Python 3.13+, Node 22+, and PostgreSQL 17 running, create an empty database with a login that owns it. Replace the example username and password with your PostgreSQL credentials. The API applies migrations and seeds the demo on its first launch.

```sh
createdb -h 127.0.0.1 -U YOUR_POSTGRES_USER ascertain_demo
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
cd backend
DATABASE_URL='postgresql://YOUR_POSTGRES_USER:YOUR_PASSWORD@127.0.0.1:5432/ascertain_demo' ../.venv/bin/python -m uvicorn main:app --reload --no-access-log
```

In a second terminal:

```sh
cd frontend
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). Vite proxies `/api` to FastAPI. Set `API_PROXY_TARGET` in the frontend shell to use a different backend address. Run `npm run build`, `npm run lint`, or `npm run format` from `frontend`.

## Tests

Run API and UI unit tests without PostgreSQL:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements-dev.txt
(cd backend && ../.venv/bin/python -m pytest -q)
(cd frontend && npm ci && npm run test:unit)
```

Run these from the project root while the seeded Compose demo is up:

```sh
python3 scripts/smoke.py http://127.0.0.1:5173/api
python3 scripts/edge_cases.py
python3 scripts/security_checks.py
docker compose exec -T api python verify_runtime_access.py
python3 scripts/scale.py --patients 250 --clients 8
```

The scale check creates a uniquely named cohort, verifies every page and the sort tie-breaker, exercises concurrent search and filtering, then removes its temporary patients. It reports throughput and p95 latency for the local run. The [verification log](knowledge/wiki/verification.md) records the tested scenarios and results.

Run the browser cases from `frontend` after `npm ci`:

```sh
npx playwright install chromium
npm run test:e2e
```

Set `PLAYWRIGHT_CHANNEL=chrome` to use installed Chrome or `DEMO_URL` to target a different preview. The browser tests simulate delayed requests and network failures, and exercise real Compose routes at 375px.

## Time spent

I spent about 3 hours on the take-home total.

## Architecture

- **React, TypeScript, Vite, and React Router.** TanStack Query manages remote state and invalidates affected views after writes. Directory filters and pagination live in the URL. Search input stays responsive while requests are debounced and superseded requests are cancelled.
- **FastAPI and PostgreSQL.** Pydantic validates requests, Psycopg pools connections, and parameterized SQL handles pagination, search, sorting, and counts. Stable ordering includes the record ID. Alembic revisions in `backend/migrations` manage the schema. Request logs record the method, route template, status, and elapsed time.
- **Chart summary.** Profile facts and three recent excerpts appear alongside documented procedures within an estimated recovery period or a one-month follow-up window, regardless of note age. Source links use permanent note IDs and display patient-local note numbers.
- **Deployment scope.** This is a loopback-only demo with synthetic data. See [security controls and production requirements](SECURITY.md) before considering real patient data. At a much larger scale, revisit substring indexing and offset pagination.

The [growth plan](knowledge/wiki/architecture.md#growth-path) covers connection limits, additional user roles, complex workflows, and real-time worklists.

## Release packaging

The [GitHub Actions workflow](.github/workflows/verify.yml) runs lint, unit, API, browser, and load checks. A version tag or manual run also validates that the API, web, and migration images can be exported. To retain a bundle locally, run:

```sh
bash scripts/package-release.sh /absolute/path/to/patient-registry.tar
```

See the [take-home coverage matrix](knowledge/wiki/requirements.md) and [project wiki](knowledge/wiki/index.md) for decisions and verification history.
