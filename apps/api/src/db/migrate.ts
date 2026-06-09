#!/usr/bin/env tsx
// Runs pending Drizzle migrations against DATABASE_URL.
// Invoked by the production start_command before the app boots, and locally
// via `pnpm db:migrate`. Unlike `drizzle-kit push`, this only applies
// version-controlled migration files under `./drizzle/` and records progress
// in the `__drizzle_migrations` table — no ad-hoc schema diffing.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsFolder = path.resolve(__dirname, "../../drizzle");

async function ensureMoodboardSchema(client: ReturnType<typeof postgres>) {
  const [existing] = await client<{ moodboards: string | null; moodboardItems: string | null }[]>`
    select
      to_regclass('public.moodboards')::text as moodboards,
      to_regclass('public.moodboard_items')::text as "moodboardItems"
  `;

  if (existing?.moodboards && existing.moodboardItems) return;

  console.warn(
    "[db:migrate] moodboard tables are missing after migrate; applying idempotent schema repair",
  );

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "moodboards" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" text NOT NULL,
      "name" text NOT NULL,
      "description" text DEFAULT '' NOT NULL,
      "tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
      "style_summary" text DEFAULT '' NOT NULL,
      "cover_asset_id" uuid,
      "deleted_at" timestamp with time zone,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "moodboard_items" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "moodboard_id" uuid NOT NULL,
      "asset_id" uuid NOT NULL,
      "note" text DEFAULT '' NOT NULL,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL
    );

    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'moodboard_items_moodboard_id_moodboards_id_fk'
      ) THEN
        ALTER TABLE "moodboard_items"
          ADD CONSTRAINT "moodboard_items_moodboard_id_moodboards_id_fk"
          FOREIGN KEY ("moodboard_id") REFERENCES "public"."moodboards"("id")
          ON DELETE cascade ON UPDATE no action;
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'moodboard_items_asset_id_assets_id_fk'
      ) THEN
        ALTER TABLE "moodboard_items"
          ADD CONSTRAINT "moodboard_items_asset_id_assets_id_fk"
          FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id")
          ON DELETE cascade ON UPDATE no action;
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'moodboards_user_id_user_id_fk'
      ) THEN
        ALTER TABLE "moodboards"
          ADD CONSTRAINT "moodboards_user_id_user_id_fk"
          FOREIGN KEY ("user_id") REFERENCES "public"."user"("id")
          ON DELETE cascade ON UPDATE no action;
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'moodboards_cover_asset_id_assets_id_fk'
      ) THEN
        ALTER TABLE "moodboards"
          ADD CONSTRAINT "moodboards_cover_asset_id_assets_id_fk"
          FOREIGN KEY ("cover_asset_id") REFERENCES "public"."assets"("id")
          ON DELETE set null ON UPDATE no action;
      END IF;
    END $$;

    CREATE INDEX IF NOT EXISTS "idx_moodboard_items_board_sort"
      ON "moodboard_items" USING btree ("moodboard_id","sort_order");
    CREATE UNIQUE INDEX IF NOT EXISTS "idx_moodboard_items_board_asset_unique"
      ON "moodboard_items" USING btree ("moodboard_id","asset_id");
    CREATE INDEX IF NOT EXISTS "idx_moodboards_user_updated"
      ON "moodboards" USING btree ("user_id","updated_at","id");
    CREATE INDEX IF NOT EXISTS "idx_moodboards_user_deleted"
      ON "moodboards" USING btree ("user_id","deleted_at");
  `);
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("[db:migrate] DATABASE_URL is not set");
    process.exit(1);
  }

  console.log(`[db:migrate] applying migrations from ${migrationsFolder}`);

  // Drizzle's migrator recommends max: 1 to avoid advisory-lock contention.
  const client = postgres(databaseUrl, { max: 1 });
  const db = drizzle(client);

  try {
    await migrate(db, { migrationsFolder });
    await ensureMoodboardSchema(client);
    console.log("[db:migrate] done");
  } catch (error) {
    console.error("[db:migrate] failed:", error);
    process.exit(1);
  } finally {
    await client.end({ timeout: 5 });
  }
}

main();
