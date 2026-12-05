DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user'
      AND column_name = 'membership_tier'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user'
      AND column_name = 'plan_tier'
  ) THEN
    ALTER TABLE "user" RENAME COLUMN "membership_tier" TO "plan_tier";
  ELSIF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user'
      AND column_name = 'membership_tier'
  ) THEN
    UPDATE "user"
    SET "plan_tier" = "membership_tier"
    WHERE "plan_tier" = 'free'
      AND "membership_tier" <> 'free';

    ALTER TABLE "user" DROP COLUMN "membership_tier";
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user'
      AND column_name = 'membership_status'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user'
      AND column_name = 'subscription_status'
  ) THEN
    ALTER TABLE "user" RENAME COLUMN "membership_status" TO "subscription_status";
  ELSIF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user'
      AND column_name = 'membership_status'
  ) THEN
    UPDATE "user"
    SET "subscription_status" = "membership_status"
    WHERE "subscription_status" = 'inactive'
      AND "membership_status" <> 'inactive';

    ALTER TABLE "user" DROP COLUMN "membership_status";
  END IF;
END $$;
