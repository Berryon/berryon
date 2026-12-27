# 005 Desktop runtime uses embedded PGlite and local filesystem storage

Recorded after the Phase 0 empirical spike across the existing API schema, migrations,
and transaction call sites.

Berryon's API relies heavily on PostgreSQL semantics (69 Drizzle migrations, 67 `pgTable`
definitions, `jsonb`, `uuid`, `pgEnum`, triggers, `FOR UPDATE SKIP LOCKED`,
`pg_advisory_xact_lock`, Better Auth's `pg` adapter, and `@mastra/pg`). Rewriting the data
layer for SQLite would split migrations and query dialects permanently across Cloud,
Self-Host, and Desktop.

The Phase 0 audit verified that:
1. `@electric-sql/pglite` applies all 69 existing SQL migrations cleanly (~209ms cold,
   ~38ms warm boot) when multi-statement migration chunks run through `tx.exec()`.
2. All 104 `.transaction()` callbacks in `apps/api/src` pass `tx` explicitly to helper
   functions with zero outer-`db` calls, avoiding single-connection deadlocks.
3. `@mastra/pg` `WorkflowsPG` accepts a custom `DbClient`, allowing a thin PGlite adapter
   without reimplementing Mastra workflow snapshot storage.

Therefore, the Electron desktop build runs a single host-managed backend `utilityProcess`
serving the static SPA, Hono API, in-process generation worker, PGlite (`DB_DRIVER=pglite`),
and local filesystem object storage (`STORAGE_DRIVER=fs`) over `127.0.0.1` with a per-launch
desktop authentication token injected by Electron Main.

Keep `DB_DRIVER=postgres` and `STORAGE_DRIVER=s3` as the defaults so Cloud and Docker
Self-Host behavior remain unchanged. Keep `drizzle-orm/pglite` `execute()` results
normalized to array-like objects (with `.rows` preserved) so existing raw SQL callers keep
working identically across both drivers.
