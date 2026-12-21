ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "editor_type" text DEFAULT 'canvas' NOT NULL;--> statement-breakpoint
UPDATE "projects" SET "editor_type" = 'flow' WHERE "canvas_data"->>'format' = 'berryon-node-flow' AND "editor_type" <> 'flow';--> statement-breakpoint
CREATE OR REPLACE FUNCTION sync_projects_editor_type() RETURNS trigger AS $$
BEGIN
  NEW.editor_type := CASE WHEN NEW.canvas_data->>'format' = 'berryon-node-flow' THEN 'flow' ELSE 'canvas' END;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS projects_sync_editor_type_trg ON "projects";--> statement-breakpoint
CREATE TRIGGER projects_sync_editor_type_trg
BEFORE INSERT OR UPDATE OF "canvas_data" ON "projects"
FOR EACH ROW EXECUTE FUNCTION sync_projects_editor_type();--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "balance_ledger_user_created_id_idx" ON "balance_ledger" USING btree ("user_id","created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "generation_tasks_agent_run_id_idx" ON "generation_tasks" USING btree (("request_payload" #>> '{metadata,agent,runId}')) WHERE ("generation_tasks"."request_payload" #>> '{metadata,agent,runId}') IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_user_editor_updated_idx" ON "projects" USING btree ("user_id","editor_type","updated_at" DESC NULLS FIRST,"id" DESC NULLS FIRST) WHERE "projects"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_assets_thumbnail_r2_key" ON "assets" USING btree ("thumbnail_r2_key") WHERE "assets"."thumbnail_r2_key" IS NOT NULL;