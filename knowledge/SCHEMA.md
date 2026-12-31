# Project wiki schema

This repository uses a file-based [LLM wiki](https://dexio.wiki/guides/llm-wiki/) for knowledge that should survive a development session.

- `raw/` holds source records and provenance. Keep dated inputs unchanged. Put private copies under `raw/private/` and avoid copying recruiting correspondence or credentials into the shareable project.
- `wiki/` holds synthesis pages. Each page states its scope, links to supporting sources, and cross-links to the other pages it affects.
- `wiki/index.md` is the entry point. `wiki/log.md` is append-only, with dated entries for ingest, decisions, verification, and lint.

## Maintain the wiki

1. **Ingest.** Add the source with its origin and collection date. Update affected pages and the index. Distinguish a brief requirement from an implementation choice.
2. **Query.** Start with the index, read relevant pages, and check the source or code for consequential claims. Write durable findings back to the applicable page.
3. **Lint.** Check that links resolve, implementation claims match code, and test claims are backed by a recorded result. Record gaps in the log and distinguish planned checks from completed checks.
