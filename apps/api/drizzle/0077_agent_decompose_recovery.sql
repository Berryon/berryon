-- PostgreSQL builds generation_tasks_agent_decompose_idx CONCURRENTLY via db:indexes.
-- Desktop runs only the transactional migrations, on its single PGlite connection.
DO $$
BEGIN
  IF version() LIKE '%(PGlite %' THEN
    CREATE INDEX IF NOT EXISTS "generation_tasks_agent_decompose_idx"
      ON "generation_tasks" ("user_id", "project_id", "created_at" DESC NULLS FIRST, "id" DESC NULLS FIRST)
      WHERE "deleted_at" IS NULL AND "source" = 'agent' AND "request_payload"->>'operation' = 'decompose';
  END IF;
END $$;
