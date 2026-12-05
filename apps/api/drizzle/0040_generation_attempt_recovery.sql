ALTER TABLE "generation_attempts" ADD COLUMN "callback_request_id" text;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD COLUMN "provider_outputs" jsonb;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD COLUMN "recovery_pending" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD CONSTRAINT "generation_attempts_provider_outputs_array_check" CHECK ("generation_attempts"."provider_outputs" IS NULL OR jsonb_typeof("generation_attempts"."provider_outputs") = 'array');