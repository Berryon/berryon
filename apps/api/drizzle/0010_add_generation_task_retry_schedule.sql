DROP INDEX "generation_tasks_dequeue_idx";--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD COLUMN "next_attempt_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "generation_tasks_dequeue_idx" ON "generation_tasks" USING btree ("priority","next_attempt_at","created_at") WHERE "generation_tasks"."status" = 'queued';