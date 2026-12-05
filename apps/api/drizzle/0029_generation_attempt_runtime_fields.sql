ALTER TABLE "generation_attempts" ADD COLUMN "provider_endpoint" text NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD COLUMN "input_fingerprint" text NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD COLUMN "provider_deadline_at" timestamp with time zone NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD COLUMN "poll_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD CONSTRAINT "generation_attempts_poll_count_check" CHECK ("generation_attempts"."poll_count" >= 0);--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD CONSTRAINT "generation_attempts_input_fingerprint_check" CHECK ("generation_attempts"."input_fingerprint" ~ '^[0-9a-f]{64}$');--> statement-breakpoint
ALTER TABLE "generation_dispatch_outbox" ADD CONSTRAINT "generation_dispatch_outbox_workflow_id_length_check" CHECK (char_length("generation_dispatch_outbox"."workflow_instance_id") BETWEEN 1 AND 100);--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD CONSTRAINT "generation_tasks_workflow_id_length_check" CHECK ("generation_tasks"."workflow_instance_id" IS NULL OR char_length("generation_tasks"."workflow_instance_id") BETWEEN 1 AND 100);