ALTER TABLE "flow_runs" ADD COLUMN "agent" jsonb;--> statement-breakpoint
ALTER TABLE "flow_runs" ADD COLUMN "continued" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "flow_runs_proposal" ON "flow_runs" USING btree ("project_id","group_id") WHERE "flow_runs"."agent" is not null;