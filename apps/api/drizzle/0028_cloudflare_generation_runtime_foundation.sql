CREATE TABLE "generation_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"submission_key" text NOT NULL,
	"provider" text NOT NULL,
	"provider_model" text NOT NULL,
	"status" text NOT NULL,
	"provider_request_id" text,
	"error_code" text,
	"error_message" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "generation_attempts_number_check" CHECK ("generation_attempts"."number" > 0),
	CONSTRAINT "generation_attempts_status_check" CHECK ("generation_attempts"."status" IN ('prepared', 'submitting', 'submitted', 'submission_unknown', 'waiting_provider', 'succeeded', 'failed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "generation_dispatch_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"workflow_instance_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text,
	"dispatched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "generation_dispatch_outbox_status_check" CHECK ("generation_dispatch_outbox"."status" IN ('pending', 'dispatched', 'dead')),
	CONSTRAINT "generation_dispatch_outbox_attempt_count_check" CHECK ("generation_dispatch_outbox"."attempt_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "generation_lane_leases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lane_key" text NOT NULL,
	"task_id" uuid NOT NULL,
	"attempt_id" uuid NOT NULL,
	"lease_token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "generation_lane_leases_attempt_id_unique" UNIQUE("attempt_id"),
	CONSTRAINT "generation_lane_leases_lease_token_unique" UNIQUE("lease_token")
);
--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD COLUMN "execution_engine" text DEFAULT 'legacy_worker' NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD COLUMN "workflow_instance_id" text;--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD COLUMN "execution_phase" text;--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD COLUMN "cancellation_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD COLUMN "state_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD CONSTRAINT "generation_attempts_task_id_generation_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."generation_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_dispatch_outbox" ADD CONSTRAINT "generation_dispatch_outbox_task_id_generation_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."generation_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_lane_leases" ADD CONSTRAINT "generation_lane_leases_task_id_generation_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."generation_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_lane_leases" ADD CONSTRAINT "generation_lane_leases_attempt_id_generation_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."generation_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "generation_attempts_task_created_idx" ON "generation_attempts" USING btree ("task_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "generation_attempts_provider_request_id_unique" ON "generation_attempts" USING btree ("provider","provider_request_id") WHERE "generation_attempts"."provider_request_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "generation_attempts_task_number_unique" ON "generation_attempts" USING btree ("task_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "generation_attempts_submission_key_unique" ON "generation_attempts" USING btree ("submission_key");--> statement-breakpoint
CREATE INDEX "generation_dispatch_outbox_due_idx" ON "generation_dispatch_outbox" USING btree ("status","next_attempt_at") WHERE "generation_dispatch_outbox"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "generation_dispatch_outbox_task_id_unique" ON "generation_dispatch_outbox" USING btree ("task_id");--> statement-breakpoint
CREATE UNIQUE INDEX "generation_dispatch_outbox_workflow_instance_id_unique" ON "generation_dispatch_outbox" USING btree ("workflow_instance_id");--> statement-breakpoint
CREATE INDEX "generation_lane_leases_lane_expires_idx" ON "generation_lane_leases" USING btree ("lane_key","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "generation_tasks_idempotency_key_unique" ON "generation_tasks" USING btree ("user_id","idempotency_key") WHERE "generation_tasks"."idempotency_key" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "generation_tasks_workflow_instance_id_unique" ON "generation_tasks" USING btree ("workflow_instance_id") WHERE "generation_tasks"."workflow_instance_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD CONSTRAINT "generation_tasks_execution_engine_check" CHECK ("generation_tasks"."execution_engine" IN ('legacy_worker', 'cloudflare_workflow'));--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD CONSTRAINT "generation_tasks_idempotency_key_length_check" CHECK ("generation_tasks"."idempotency_key" IS NULL OR char_length("generation_tasks"."idempotency_key") BETWEEN 1 AND 200);--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD CONSTRAINT "generation_tasks_execution_phase_check" CHECK ("generation_tasks"."execution_phase" IS NULL OR "generation_tasks"."execution_phase" IN ('dispatching', 'waiting_lane', 'submitting', 'submission_unknown', 'waiting_provider', 'materializing', 'finalizing'));--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD CONSTRAINT "generation_tasks_workflow_identity_check" CHECK ("generation_tasks"."execution_engine" = 'legacy_worker' OR ("generation_tasks"."idempotency_key" IS NOT NULL AND "generation_tasks"."workflow_instance_id" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD CONSTRAINT "generation_tasks_state_version_check" CHECK ("generation_tasks"."state_version" >= 0);