ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "editor_type" text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "editor_type" SET DEFAULT 'canvas';--> statement-breakpoint
CREATE OR REPLACE FUNCTION sync_projects_editor_type() RETURNS trigger AS $$
BEGIN
  NEW.editor_type := CASE WHEN NEW.canvas_data->>'format' = 'berryon-node-flow' THEN 'flow' ELSE 'canvas' END;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS projects_sync_editor_type_trg ON "projects";--> statement-breakpoint
CREATE TRIGGER projects_sync_editor_type_trg
BEFORE INSERT OR UPDATE OF "canvas_data" ON "projects"
FOR EACH ROW EXECUTE FUNCTION sync_projects_editor_type();
-- balance_ledger_user_created_id_idx, generation_tasks_agent_run_id_idx, projects_user_editor_updated_idx, and idx_assets_thumbnail_r2_key are built CONCURRENTLY by db:indexes.
