/**
 * Test Setup
 * Initializes test environment and provides utilities for database cleanup
 */

import type { PlanTier, SubscriptionBillingInterval, SubscriptionStatus } from "@repo/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { closeDatabase, getDb } from "../db";
import { resetDefaultServices } from "../middleware/services";

// Tables that need cleanup between tests.
const CLEANUP_TABLES = [
  "project_review_presence",
  "project_review_comments",
  "project_review_threads",
  "project_review_invitations",
  "project_review_members",
  "project_review_links",
  "security_events",
  "blocked_ips",
  "generation_tickets",
  "moodboard_items",
  "moodboards",
  "asset_copy_receipts",
  "asset_folder_copy_receipts",
  "asset_folder_delete_receipts",
  "tts_requests",
  "assets",
  "asset_folders",
  "user_storage_usage",
  "explore_assets",
  "explore_works",
  "explore_categories",
  "generation_attempts",
  "generation_dispatch_outbox",
  "generation_lane_leases",
  "generation_tasks",
  "project_agent_files",
  "project_agent_memories",
  "agent_run_reviews",
  "agent_run_questions",
  "mastra_workflow_snapshot",
  "agent_run_inputs",
  "agent_events",
  "agent_steps",
  "agent_deliverable_attempts",
  "agent_deliverables",
  "agent_runs",
  "agent_messages",
  "referrals",
  "feedback",
  "reward_events",
  "credit_records",
  "ai_usage_history",
  "ai_images",
  "media_uploads",
  "payment_notifications",
  "stripe_webhook_events",
  "orders",
  "flow_templates",
  "subject_refs",
  "subjects",
  "project_folders",
  "projects",
  "brand_kits",
  "team_members",
  "teams",
  "user_byok_keys",
  "session",
  "account",
  "verification",
  "user",
] as const;
const CLEANUP_TABLE_ARRAY_SQL = CLEANUP_TABLES.map((table) => `'${table}'`).join(", ");

const CLEANUP_DATABASE_SQL = `
DO $$
DECLARE
  t text;
  has_rows boolean;
  dirty text[] := ARRAY[]::text[];
BEGIN
  FOREACH t IN ARRAY ARRAY[${CLEANUP_TABLE_ARRAY_SQL}] LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I LIMIT 1)', t) INTO has_rows;
    IF has_rows THEN
      dirty := array_append(dirty, t);
    END IF;
  END LOOP;

  IF cardinality(dirty) = 0 THEN
    RETURN;
  END IF;

  BEGIN
    SET LOCAL session_replication_role = 'replica';
    FOREACH t IN ARRAY dirty LOOP
      EXECUTE format('DELETE FROM %I', t);
    END LOOP;
  EXCEPTION WHEN insufficient_privilege THEN
    EXECUTE 'TRUNCATE TABLE ' || (
      SELECT string_agg(quote_ident(name), ', ') FROM unnest(dirty) AS name
    ) || ' CASCADE';
  END;
END $$;
`;

/**
 * Clean up all test data from the database.
 * Only clears tables that actually contain rows, avoiding 60-table TRUNCATE DDL lock/relfilenode churn.
 */
export async function cleanupDatabase(): Promise<void> {
  await getDb().execute(sql.raw(CLEANUP_DATABASE_SQL));
}

/**
 * Create a test user and return their ID
 */
export async function createTestUser(overrides?: {
  id?: string;
  name?: string;
  email?: string;
  emailVerified?: boolean;
  credits?: number;
  dailyBalance?: number;
  subscriptionBalance?: number;
  permanentBalance?: number;
  timezone?: string;
  dailyGrantedAt?: string | null; // YYYY-MM-DD
  subscriptionGrantedAt?: string | null; // YYYY-MM-DD
  planTier?: PlanTier;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionBillingInterval?: SubscriptionBillingInterval | null;
  stripeSubscriptionId?: string | null;
}): Promise<{
  id: string;
  name: string;
  email: string;
  credits: number;
  dailyBalance: number;
  subscriptionBalance: number;
  permanentBalance: number;
  timezone: string;
}> {
  const db = getDb();
  const id = overrides?.id ?? `test-user-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const name = overrides?.name ?? "Test User";
  const email = overrides?.email ?? `test-${id}@example.com`;
  // Back-compat: if `credits` is given but not the split fields, treat it as permanent.
  const dailyBalance = overrides?.dailyBalance ?? 0;
  const subscriptionBalance = overrides?.subscriptionBalance ?? 0;
  const permanentBalance =
    overrides?.permanentBalance ??
    (overrides?.credits ?? 1000) - dailyBalance - subscriptionBalance;
  const credits = dailyBalance + subscriptionBalance + permanentBalance;
  const timezone = overrides?.timezone ?? "UTC";
  const dailyGrantedAt = overrides?.dailyGrantedAt ?? null;
  const subscriptionGrantedAt = overrides?.subscriptionGrantedAt ?? null;
  const planTier = overrides?.planTier ?? "free";
  const subscriptionStatus = overrides?.subscriptionStatus ?? "inactive";
  const subscriptionBillingInterval = overrides?.subscriptionBillingInterval ?? null;
  const stripeSubscriptionId = overrides?.stripeSubscriptionId ?? null;

  await db.execute(sql`
    INSERT INTO "user" (id, name, email, email_verified, credits, daily_balance, subscription_balance,
                        permanent_balance, timezone, daily_granted_at, subscription_granted_at,
                        plan_tier, subscription_status, subscription_billing_interval,
                        stripe_subscription_id, created_at, updated_at)
    VALUES (${id}, ${name}, ${email}, ${overrides?.emailVerified ?? false}, ${credits}, ${dailyBalance}, ${subscriptionBalance},
            ${permanentBalance}, ${timezone}, ${dailyGrantedAt}, ${subscriptionGrantedAt},
            ${planTier}, ${subscriptionStatus}, ${subscriptionBillingInterval},
            ${stripeSubscriptionId}, NOW(), NOW())
  `);

  return {
    id,
    name,
    email,
    credits,
    dailyBalance,
    subscriptionBalance,
    permanentBalance,
    timezone,
  };
}

/**
 * Create a test project and return its ID
 */
export async function createTestProject(
  userId: string,
  overrides?: {
    id?: string;
    name?: string;
    description?: string;
    isPublic?: boolean;
  },
): Promise<{ id: string; name: string; userId: string }> {
  const db = getDb();
  const name = overrides?.name ?? "Test Project";
  const description = overrides?.description ?? "Test project description";
  const isPublic = overrides?.isPublic ?? false;

  const result = await db.execute(sql`
    INSERT INTO "projects" (user_id, name, description, is_public, canvas_data, created_at, updated_at)
    VALUES (${userId}, ${name}, ${description}, ${isPublic}, '[]', NOW(), NOW())
    RETURNING id
  `);

  const id = (result as unknown as { id: string }[])[0]?.id;
  if (!id) {
    throw new Error("Failed to create test project");
  }

  return { id, name, userId };
}

/**
 * Create a test session for authentication
 */
export async function createTestSession(
  userId: string,
): Promise<{ id: string; token: string; userId: string }> {
  const db = getDb();
  const id = `test-session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const token = `test-token-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  await db.execute(sql`
    INSERT INTO "session" (id, user_id, token, expires_at, created_at, updated_at)
    VALUES (${id}, ${userId}, ${token}, ${expiresAt}, NOW(), NOW())
  `);

  return { id, token, userId };
}

// Global test setup
beforeAll(async () => {
  // Ensure database connection is established
  getDb();
});

beforeEach(async () => {
  // Clean up database before each test
  await cleanupDatabase();
  // Reset service singletons
  resetDefaultServices();
});

afterAll(async () => {
  await closeDatabase();
});
