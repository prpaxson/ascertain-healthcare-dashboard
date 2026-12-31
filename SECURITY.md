# Security scope

Patient Registry is a loopback-only take-home demo for synthetic records. Keep real patient data out of it.

## Controls in the demo

- Psycopg binds patient, note, and search values as parameters. The sort options map to fixed SQL expressions. Search escapes LIKE wildcards when the user enters literal characters. The Bobby Tables fixture uses an apostrophe, parentheses, and a semicolon in the name on file, and the integration checks cover quotes, semicolons, and literal wildcards as stored and searched data.
- Docker Compose runs Alembic and demo seeding with a database owner in a separate one-shot service. The API uses a restricted login that can read and write chart rows but lacks table ownership, persistent schema creation, and migration access. CI checks actual grants from the runtime connection. Native development uses a single owner connection by default.
- The API responds with `Cache-Control: no-store`, rejects unexpected Host headers, and omits submitted values from validation responses. Request logs record the method, route template, status, and duration. Nginx applies an upload-size limit, a same-origin script policy, and protections against framing and referrer disclosure.
- Recovery summaries read local, structured records and quoted note text. The summary cannot execute instructions found in a note.

[OWASP SQL injection prevention](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html) · [OWASP REST security](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html) · [PostgreSQL 17 privileges](https://www.postgresql.org/docs/17/ddl-priv.html)

## Before using real patient data

A real deployment needs authenticated identities, authorization per clinic and chart, change and access audit trails, TLS, managed secrets, protected backups, incident response, and a reviewed privacy and retention model. Patient search currently lives in browser URLs for demo navigation. Production should choose a design that keeps patient identifiers out of URL history and associated telemetry. Any address verification service would require a separate privacy and vendor review.

The CI checks verify specific controls under the local demo configuration. Treat broader production readiness as its own review.
