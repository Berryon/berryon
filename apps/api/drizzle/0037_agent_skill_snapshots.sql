ALTER TABLE "agent_runs" ADD COLUMN "skill_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "client_submission_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_runs_submission_unique" ON "agent_runs" USING btree ("user_id","project_id","client_submission_id");