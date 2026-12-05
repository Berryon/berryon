ALTER TABLE "agent_runs" ADD COLUMN "request_id" text;--> statement-breakpoint
CREATE INDEX "agent_runs_request_id_idx" ON "agent_runs" USING btree ("request_id");