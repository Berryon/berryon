ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "canvas_revision" bigint DEFAULT 0 NOT NULL;
