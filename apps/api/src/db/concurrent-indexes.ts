import type postgres from "postgres";

interface ConcurrentIndexSpec {
  name: string;
  createSql: string;
}

/**
 * High-ROI indexes managed outside Drizzle's single-transaction migrator so production
 * deployments use `CREATE INDEX CONCURRENTLY` and never block table reads or writes.
 *
 * Every entry here must also be declared in `src/db/schema*.ts` so `drizzle-kit push`
 * (test DB) and `db:migrate` (production) converge on the exact same schema.
 */
export const CONCURRENT_INDEXES: readonly ConcurrentIndexSpec[] = [
  // Auth / session / billing lookups
  {
    name: "account_user_id_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "account_user_id_idx" ON "account" USING btree ("user_id")`,
  },
  {
    name: "account_provider_account_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "account_provider_account_idx" ON "account" USING btree ("provider_id","account_id")`,
  },
  {
    name: "session_user_created_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "session_user_created_idx" ON "session" USING btree ("user_id","created_at" DESC NULLS LAST)`,
  },
  {
    name: "session_expires_at_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "session_expires_at_idx" ON "session" USING btree ("expires_at")`,
  },
  {
    name: "verification_identifier_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "verification_identifier_idx" ON "verification" USING btree ("identifier")`,
  },
  {
    name: "user_stripe_subscription_id_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "user_stripe_subscription_id_idx" ON "user" USING btree ("stripe_subscription_id") WHERE "stripe_subscription_id" IS NOT NULL`,
  },
  {
    name: "user_stripe_customer_id_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "user_stripe_customer_id_idx" ON "user" USING btree ("stripe_customer_id") WHERE "stripe_customer_id" IS NOT NULL`,
  },

  // Legacy credits, orders, referrals, rewards
  {
    name: "credit_records_user_created_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "credit_records_user_created_idx" ON "credit_records" USING btree ("user_id","created_at" DESC NULLS LAST)`,
  },
  {
    name: "credit_records_user_type_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "credit_records_user_type_idx" ON "credit_records" USING btree ("user_id","type")`,
  },
  {
    name: "orders_user_status_created_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "orders_user_status_created_idx" ON "orders" USING btree ("user_id","status","created_at" DESC NULLS LAST)`,
  },
  {
    name: "referrals_referred_pending_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "referrals_referred_pending_idx" ON "referrals" USING btree ("referred_id") WHERE "referrer_reward_status" = 'pending'`,
  },
  {
    name: "reward_events_user_type_status_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "reward_events_user_type_status_idx" ON "reward_events" USING btree ("user_id","type","status")`,
  },
  {
    name: "reward_events_email_type_status_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "reward_events_email_type_status_idx" ON "reward_events" USING btree ("email_hash","type","status") WHERE "email_hash" IS NOT NULL`,
  },
  {
    name: "reward_events_ip_type_status_qualified_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "reward_events_ip_type_status_qualified_idx" ON "reward_events" USING btree ("ip_hash","type","status","qualified_at") WHERE "ip_hash" IS NOT NULL`,
  },

  {
    name: "balance_ledger_user_created_id_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "balance_ledger_user_created_id_idx" ON "balance_ledger" USING btree ("user_id","created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST)`,
  },
  // Projects & reviews
  {
    name: "projects_user_updated_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "projects_user_updated_idx" ON "projects" USING btree ("user_id","updated_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "deleted_at" IS NULL`,
  },
  {
    name: "projects_user_folder_updated_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "projects_user_folder_updated_idx" ON "projects" USING btree ("user_id","folder_id","updated_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "deleted_at" IS NULL`,
  },
  {
    name: "projects_user_editor_updated_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "projects_user_editor_updated_idx" ON "projects" USING btree ("user_id","editor_type","updated_at" DESC NULLS FIRST,"id" DESC NULLS FIRST) WHERE "deleted_at" IS NULL`,
  },
  {
    name: "project_review_threads_project_created_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "project_review_threads_project_created_idx" ON "project_review_threads" USING btree ("project_id","created_at")`,
  },
  {
    name: "project_review_comments_thread_created_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "project_review_comments_thread_created_idx" ON "project_review_comments" USING btree ("thread_id","created_at")`,
  },

  // Assets (replaces narrow idx_assets_user_id / idx_assets_team_id)
  {
    name: "idx_assets_personal_created",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "idx_assets_personal_created" ON "assets" USING btree ("user_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "team_id" IS NULL`,
  },
  {
    name: "idx_assets_team_created",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "idx_assets_team_created" ON "assets" USING btree ("team_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "team_id" IS NOT NULL`,
  },
  {
    name: "idx_assets_user_folder_created",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "idx_assets_user_folder_created" ON "assets" USING btree ("user_id","folder_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST)`,
  },
  {
    name: "idx_assets_thumbnail_r2_key",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "idx_assets_thumbnail_r2_key" ON "assets" USING btree ("thumbnail_r2_key") WHERE "thumbnail_r2_key" IS NOT NULL`,
  },

  // Generation pipeline & media history (partial indexes keep write overhead minimal)
  {
    name: "generation_tasks_agent_updated_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "generation_tasks_agent_updated_idx" ON "generation_tasks" USING btree ("updated_at") WHERE "source" = 'agent'`,
  },
  {
    name: "generation_tasks_agent_run_id_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "generation_tasks_agent_run_id_idx" ON "generation_tasks" USING btree (("request_payload" #>> '{metadata,agent,runId}')) WHERE ("request_payload" #>> '{metadata,agent,runId}') IS NOT NULL`,
  },
  {
    name: "generation_tasks_user_active_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "generation_tasks_user_active_idx" ON "generation_tasks" USING btree ("user_id") WHERE "status" IN ('queued', 'running') AND "deleted_at" IS NULL`,
  },
  {
    name: "generation_tasks_active_engine_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "generation_tasks_active_engine_idx" ON "generation_tasks" USING btree ("execution_engine","status","updated_at") WHERE "status" NOT IN ('succeeded', 'failed', 'cancelled')`,
  },
  {
    name: "generation_tasks_user_project_created_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "generation_tasks_user_project_created_idx" ON "generation_tasks" USING btree ("user_id","project_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "deleted_at" IS NULL`,
  },
  {
    name: "generation_dispatch_outbox_dead_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "generation_dispatch_outbox_dead_idx" ON "generation_dispatch_outbox" USING btree ("next_attempt_at") WHERE "status" = 'dead'`,
  },
  {
    name: "generation_lane_leases_task_id_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "generation_lane_leases_task_id_idx" ON "generation_lane_leases" USING btree ("task_id")`,
  },
  {
    name: "ai_images_user_created_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "ai_images_user_created_idx" ON "ai_images" USING btree ("user_id","created_at" DESC NULLS LAST)`,
  },
  {
    name: "ai_usage_history_user_created_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "ai_usage_history_user_created_idx" ON "ai_usage_history" USING btree ("user_id","created_at" DESC NULLS LAST)`,
  },

  // Agent runtime
  {
    name: "agent_runs_updated_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "agent_runs_updated_idx" ON "agent_runs" USING btree ("updated_at")`,
  },
  {
    name: "agent_runs_project_running_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "agent_runs_project_running_idx" ON "agent_runs" USING btree ("project_id","updated_at") WHERE "status" = 'running'`,
  },
  {
    name: "agent_runs_billing_pending_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "agent_runs_billing_pending_idx" ON "agent_runs" USING btree ("updated_at") WHERE "billing_status" = 'pending'`,
  },
  {
    name: "agent_events_run_sequence_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "agent_events_run_sequence_idx" ON "agent_events" USING btree ("run_id","sequence")`,
  },
  {
    name: "agent_run_questions_run_id_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "agent_run_questions_run_id_idx" ON "agent_run_questions" USING btree ("run_id")`,
  },

  // Explore public feeds
  {
    name: "explore_works_live_updated_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "explore_works_live_updated_idx" ON "explore_works" USING btree ("updated_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "is_public" = true AND "deleted_at" IS NULL`,
  },
  {
    name: "explore_works_live_cat_updated_idx",
    createSql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "explore_works_live_cat_updated_idx" ON "explore_works" USING btree ("public_category_slug","updated_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "is_public" = true AND "deleted_at" IS NULL`,
  },
];

const SUPERSEDED_INDEXES = ["idx_assets_user_id", "idx_assets_team_id"] as const;

/**
 * Ensures all performance indexes exist using `CREATE INDEX CONCURRENTLY` (non-blocking).
 * Recovers automatically if a previous interrupted deployment left an INVALID index.
 */
export async function ensureConcurrentIndexes(client: postgres.Sql): Promise<void> {
  // Check existing index validity in one catalog query to skip already-valid indexes quickly.
  const indexNames = CONCURRENT_INDEXES.map((spec) => spec.name);
  const existing = await client<Array<{ index_name: string; is_valid: boolean }>>`
    SELECT c.relname AS index_name, i.indisvalid AS is_valid
    FROM pg_index i
    JOIN pg_class c ON c.oid = i.indexrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = current_schema()
      AND c.relname = ANY(${indexNames})
  `;
  const existingMap = new Map(existing.map((row) => [row.index_name, row.is_valid]));

  // Concurrent index builds never block reads or writes; clear lock_timeout so waiting for an
  // active transaction to finish its snapshot phase does not abort the build prematurely.
  await client.unsafe("SET lock_timeout = 0");

  const editorTypeCols = await client<Array<{ column_name: string }>>`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'projects'
      AND column_name = 'editor_type'
  `;
  if (editorTypeCols.length > 0) {
    while (true) {
      const updated = await client<Array<{ id: string }>>`
        WITH batch AS (
          SELECT id
          FROM "projects"
          WHERE "editor_type" = 'canvas'
            AND "canvas_data"->>'format' = 'berryon-node-flow'
          LIMIT 500
        )
        UPDATE "projects" p
        SET "editor_type" = 'flow'
        FROM batch
        WHERE p.id = batch.id
        RETURNING p.id
      `;
      if (updated.length < 500) break;
    }
  }

  for (const spec of CONCURRENT_INDEXES) {
    const valid = existingMap.get(spec.name);
    if (valid === true) continue;
    if (valid === false) {
      console.warn(`[db:migrate] dropping invalid concurrent index "${spec.name}" before rebuild`);
      await client.unsafe(`DROP INDEX CONCURRENTLY IF EXISTS "${spec.name}"`);
    }
    try {
      await client.unsafe(spec.createSql);
    } catch (error) {
      if ((error as { code?: string })?.code === "42703") {
        console.warn(`[db:indexes] skipping "${spec.name}" until pending column migration runs`);
        continue;
      }
      throw error;
    }
  }

  // Drop superseded indexes only after their replacements are built and valid.
  for (const legacyName of SUPERSEDED_INDEXES) {
    await client.unsafe(`DROP INDEX CONCURRENTLY IF EXISTS "${legacyName}"`);
  }
}
