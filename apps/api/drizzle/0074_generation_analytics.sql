ALTER TABLE "generation_tasks" ADD COLUMN "analytics_reported_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "analytics_identity" jsonb;
-- generation_tasks_analytics_due_idx is built CONCURRENTLY by db:indexes.
