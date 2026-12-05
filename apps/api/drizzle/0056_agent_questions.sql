CREATE TABLE "agent_run_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"tool_call_id" text NOT NULL,
	"question" jsonb NOT NULL,
	"context" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"answer" jsonb,
	"needs_continuation" boolean DEFAULT false NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_questions_state_check" CHECK (("agent_run_questions"."status" = 'answered' AND "agent_run_questions"."answer" IS NOT NULL) OR ("agent_run_questions"."status" IN ('pending', 'cancelled') AND "agent_run_questions"."answer" IS NULL AND NOT "agent_run_questions"."needs_continuation"))
);
--> statement-breakpoint
CREATE TABLE "mastra_workflow_snapshot" (
	"workflow_name" text NOT NULL,
	"run_id" text NOT NULL,
	"resourceId" text,
	"berryon_run_id" uuid GENERATED ALWAYS AS (CASE WHEN "workflow_name" IN ('agentic-loop', 'executionWorkflow') THEN "run_id"::uuid END) STORED,
	"snapshot" jsonb NOT NULL,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp NOT NULL,
	"createdAtZ" timestamp with time zone DEFAULT now(),
	"updatedAtZ" timestamp with time zone DEFAULT now(),
	CONSTRAINT "public_mastra_workflow_snapshot_workflow_name_run_id_key" UNIQUE("workflow_name","run_id")
);
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "staged_question" jsonb;--> statement-breakpoint
ALTER TABLE "agent_run_questions" ADD CONSTRAINT "agent_run_questions_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mastra_workflow_snapshot" ADD CONSTRAINT "mastra_workflow_snapshot_berryon_run_id_agent_runs_id_fk" FOREIGN KEY ("berryon_run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_questions_live_call_unique" ON "agent_run_questions" USING btree ("run_id","tool_call_id") WHERE "agent_run_questions"."status" = 'pending' OR "agent_run_questions"."needs_continuation";--> statement-breakpoint
CREATE UNIQUE INDEX "agent_questions_pending_unique" ON "agent_run_questions" USING btree ("run_id") WHERE "agent_run_questions"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "agent_questions_continuation_idx" ON "agent_run_questions" USING btree ("updated_at") WHERE "agent_run_questions"."needs_continuation";--> statement-breakpoint
CREATE INDEX "mastra_workflow_snapshot_berryon_run_idx" ON "mastra_workflow_snapshot" USING btree ("berryon_run_id");--> statement-breakpoint
CREATE INDEX "mastra_workflow_snapshot_name_createdat_idx" ON "mastra_workflow_snapshot" USING btree ("workflow_name","createdAt" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "mastra_workflow_snapshot_name_status_createdat_idx" ON "mastra_workflow_snapshot" USING btree ("workflow_name",("snapshot" ->> 'status'),"createdAt" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "agent_runs_staged_question_idx" ON "agent_runs" USING btree ("updated_at") WHERE "agent_runs"."staged_question" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "mastra_workflow_snapshot" REPLICA IDENTITY USING INDEX "public_mastra_workflow_snapshot_workflow_name_run_id_key";
