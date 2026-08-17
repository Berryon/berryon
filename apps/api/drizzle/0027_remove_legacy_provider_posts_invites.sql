ALTER TABLE "posts" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "invite_codes" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "posts" CASCADE;--> statement-breakpoint
DROP TABLE "invite_codes" CASCADE;--> statement-breakpoint
ALTER TABLE "ai_usage_history" ALTER COLUMN "provider" SET DEFAULT 'unknown';--> statement-breakpoint
DELETE FROM "agent_events" WHERE "type" = 'confirmation_request';--> statement-breakpoint
UPDATE "agent_runs"
SET "status" = 'cancelled', "updated_at" = now()
WHERE "status" = 'waiting_for_confirmation';
