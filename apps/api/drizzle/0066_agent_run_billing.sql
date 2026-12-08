CREATE TABLE "agent_run_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"source" text NOT NULL,
	"provider" text,
	"model" text,
	"usage" jsonb,
	"requests" integer DEFAULT 0 NOT NULL,
	"settled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Runs that existed before Agent billing keep a NULL billing_status and are never charged.
-- Adding the column without a default leaves them NULL; only rows inserted afterwards get 'pending'.
ALTER TABLE "agent_runs" ADD COLUMN "billing_status" text;--> statement-breakpoint
ALTER TABLE "agent_runs" ALTER COLUMN "billing_status" SET DEFAULT 'pending';--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "charged_micro_usd" bigint;--> statement-breakpoint
ALTER TABLE "agent_run_usage" ADD CONSTRAINT "agent_run_usage_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_run_usage_run_idx" ON "agent_run_usage" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "agent_run_usage_unsettled_idx" ON "agent_run_usage" USING btree ("created_at") WHERE "agent_run_usage"."settled_at" IS NULL;
-- agent_runs_billing_pending_idx is built CONCURRENTLY by `db:indexes` (src/db/concurrent-indexes.ts).
