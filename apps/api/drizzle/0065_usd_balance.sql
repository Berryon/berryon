CREATE TABLE "balance_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"amount_micro_usd" bigint NOT NULL,
	"balance_before_micro_usd" bigint NOT NULL,
	"balance_after_micro_usd" bigint NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_usage_history" ALTER COLUMN "credits_charged" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "credits" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "agent_deliverable_attempts" ALTER COLUMN "credits" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "ai_images" ADD COLUMN "cost_micro_usd" bigint;--> statement-breakpoint
ALTER TABLE "ai_usage_history" ADD COLUMN "charged_micro_usd" bigint;--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD COLUMN "reserved_micro_usd" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_tasks" ADD COLUMN "charged_micro_usd" bigint;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "balance_micro_usd_granted" bigint;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "balance_micro_usd" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_deliverable_attempts" ADD COLUMN "micro_usd" bigint;--> statement-breakpoint
ALTER TABLE "balance_ledger" ADD CONSTRAINT "balance_ledger_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "balance_ledger_user_created_idx" ON "balance_ledger" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "balance_ledger_user_type_idx" ON "balance_ledger" USING btree ("user_id","type");--> statement-breakpoint
CREATE INDEX "balance_ledger_user_task_idx" ON "balance_ledger" USING btree ("user_id",("metadata"->>'taskId'));--> statement-breakpoint
-- USD switch, expand phase. Old code may keep serving while this runs and for a
-- short time after it. Two triggers mirror any credit change old code makes
-- into the new micro-USD columns (1 credit = $0.01 = 10,000 µ$). New code never
-- writes the credit columns, so the triggers are inert afterwards. The contract
-- migration that drops the credit columns must drop these triggers first.
CREATE OR REPLACE FUNCTION "mirror_legacy_user_credits"() RETURNS trigger AS $$
BEGIN
  NEW."balance_micro_usd" := NEW."balance_micro_usd" + (NEW."credits"::bigint - OLD."credits"::bigint) * 10000;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE OR REPLACE FUNCTION "mirror_legacy_task_reservation"() RETURNS trigger AS $$
BEGIN
  NEW."reserved_micro_usd" := NEW."credits_reserved"::bigint * 10000;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
-- CREATE TRIGGER locks out concurrent writes to the table until this migration
-- commits, so the backfill below reads a stable credit balance.
CREATE TRIGGER "user_mirror_legacy_credits" BEFORE UPDATE OF "credits" ON "user" FOR EACH ROW WHEN (NEW."credits" IS DISTINCT FROM OLD."credits") EXECUTE FUNCTION "mirror_legacy_user_credits"();--> statement-breakpoint
CREATE TRIGGER "generation_tasks_mirror_legacy_reservation_insert" BEFORE INSERT ON "generation_tasks" FOR EACH ROW WHEN (NEW."credits_reserved" <> 0) EXECUTE FUNCTION "mirror_legacy_task_reservation"();--> statement-breakpoint
CREATE TRIGGER "generation_tasks_mirror_legacy_reservation_update" BEFORE UPDATE OF "credits_reserved" ON "generation_tasks" FOR EACH ROW WHEN (NEW."credits_reserved" IS DISTINCT FROM OLD."credits_reserved") EXECUTE FUNCTION "mirror_legacy_task_reservation"();--> statement-breakpoint
-- One conversion entry per user with a non-zero balance. `credits` is the sum of
-- the daily, subscription and permanent pools, so all three merge into one balance.
INSERT INTO "balance_ledger" ("user_id", "type", "amount_micro_usd", "balance_before_micro_usd", "balance_after_micro_usd", "metadata")
SELECT
  "id",
  'credit_conversion',
  "credits"::bigint * 10000,
  0,
  "credits"::bigint * 10000,
  jsonb_build_object(
    'legacyCredits', "credits",
    'legacyDailyBalance', "daily_balance",
    'legacySubscriptionBalance', "subscription_balance",
    'legacyPermanentBalance', "permanent_balance",
    'microUsdPerCredit', 10000
  )
FROM "user"
WHERE "credits" <> 0;--> statement-breakpoint
UPDATE "user" SET "balance_micro_usd" = "credits"::bigint * 10000 WHERE "credits" <> 0;--> statement-breakpoint
-- In-flight reservations keep their refund value in micro-USD.
UPDATE "generation_tasks"
SET "reserved_micro_usd" = "credits_reserved"::bigint * 10000
WHERE "credits_reservation_status" = 'reserved' AND "credits_reserved" > 0;
