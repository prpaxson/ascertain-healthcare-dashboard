# Requirements

Source: [Assignment brief entry in the source register](../raw/2026-12-30-source-register.md).

| Area | Demo implementation |
| --- | --- |
| Foundation | React with TypeScript and Vite, FastAPI, PostgreSQL, and 21 synthetic patients |
| Directory | Responsive navigation, chart links, server-side search, status filters, sorting, and pagination |
| Scheduling demo | Preferred names, a primary care clinician, one editable appointment date, and an upcoming overview worklist |
| Routes | Overview, directory, individual chart, new chart, edit chart, and a 404 |
| Patient API | List, read, create, replace, and delete patients |
| Notes | List, add with timestamp, delete with confirmation, and show a sourced chart summary with estimated procedure follow-up and patient-local numbering |
| Forms | Contact and clinical fields, input validation, inline errors, and save feedback |
| Packaging | Dockerfiles, Compose, example environment, and local-run instructions |
| Performance | Virtualized large pages, lazy-loaded routes, and memoized rows |
| Backend | Server-side sorting and filtering, request logging, and Alembic migrations |
| UI/UX | Persistent dark and light themes, multi-criteria search, and a patient status chart |
| Testing | FastAPI units, React component tests, Playwright end-to-end tests, and PostgreSQL scale checks |
| Developer experience | GitHub Actions verification and release archive validation |

The submission asks for a public GitHub repository, a concise README with setup instructions, and a Compose launch path. The README includes a walkthrough, test commands, and the time log. The team’s GitHub link is supplied through its assignment submission form after publication.

See [architecture](architecture.md) and [verification](verification.md).
