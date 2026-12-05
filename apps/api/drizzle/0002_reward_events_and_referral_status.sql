CREATE TABLE "reward_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"email_hash" text,
	"type" text NOT NULL,
	"amount" integer DEFAULT 0 NOT NULL,
	"status" text NOT NULL,
	"reason" text,
	"ip_hash" text,
	"turnstile_action" text,
	"turnstile_hostname" text,
	"referral_id" uuid,
	"metadata" jsonb,
	"qualified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "referrals" ADD COLUMN "referrer_reward_status" text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "referrals" ADD COLUMN "referrer_reward_qualified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "referrals" ADD COLUMN "referrer_reward_awarded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "referrals" ADD COLUMN "referrer_reward_blocked_reason" text;--> statement-breakpoint
UPDATE "referrals"
SET
	"referrer_reward_status" = 'granted',
	"referrer_reward_qualified_at" = "created_at",
	"referrer_reward_awarded_at" = "created_at",
	"referrer_reward_blocked_reason" = NULL
WHERE "referrer_credits_awarded" > 0;--> statement-breakpoint
ALTER TABLE "reward_events" ADD CONSTRAINT "reward_events_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
