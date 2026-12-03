CREATE TABLE "agent_deliverable_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"deliverable_id" uuid NOT NULL,
	"slot_key" text NOT NULL,
	"number" integer NOT NULL,
	"idempotency_key" text NOT NULL,
	"fingerprint" text NOT NULL,
	"request" jsonb NOT NULL,
	"lineage" jsonb NOT NULL,
	"credits" integer NOT NULL,
	"metadata" jsonb NOT NULL,
	"result_asset_id" uuid,
	"failure_reason" text,
	"settled_at" timestamp with time zone,
	CONSTRAINT "agent_deliverable_attempts_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "agent_deliverables" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"project_id" uuid NOT NULL,
	"submission_id" uuid NOT NULL,
	"snapshot" jsonb NOT NULL,
	"bindings" jsonb NOT NULL,
	"direction" text NOT NULL,
	"quote" jsonb NOT NULL,
	"slots" jsonb NOT NULL,
	"due_at" timestamp with time zone DEFAULT now(),
	"lease" uuid,
	"lease_until" timestamp with time zone,
	"model_failures" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_deliverable_attempts" ADD CONSTRAINT "agent_deliverable_attempts_result_asset_id_ai_images_id_fk" FOREIGN KEY ("result_asset_id") REFERENCES "public"."ai_images"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_deliverable_attempts" ADD CONSTRAINT "deliverable_attempt_pack_fk" FOREIGN KEY ("deliverable_id") REFERENCES "public"."agent_deliverables"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_deliverables" ADD CONSTRAINT "agent_deliverables_id_agent_runs_id_fk" FOREIGN KEY ("id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_deliverables" ADD CONSTRAINT "agent_deliverables_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_deliverables" ADD CONSTRAINT "agent_deliverables_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_deliverable_attempt_slot_idx" ON "agent_deliverable_attempts" USING btree ("deliverable_id","slot_key","number");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_deliverables_submission_idx" ON "agent_deliverables" USING btree ("user_id","project_id","submission_id");--> statement-breakpoint
CREATE INDEX "agent_deliverables_due_idx" ON "agent_deliverables" USING btree ("due_at") WHERE "agent_deliverables"."due_at" IS NOT NULL;