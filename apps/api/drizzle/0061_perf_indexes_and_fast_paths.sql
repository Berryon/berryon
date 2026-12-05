ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "signup_bonus_evaluated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "has_purchased_credits" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_run_questions" ADD COLUMN IF NOT EXISTS "continuation_lease_id" uuid;--> statement-breakpoint
ALTER TABLE "agent_run_questions" ADD COLUMN IF NOT EXISTS "continuation_lease_expires_at" timestamp with time zone;
