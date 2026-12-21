#!/usr/bin/env tsx
// Runs pending Drizzle migrations against DATABASE_URL.
// Invoked by the production start_command before the app boots, and locally
// via `pnpm db:migrate`. Unlike `drizzle-kit push`, this only applies
// version-controlled migration files under `./drizzle/` and records progress
// in the `__drizzle_migrations` table — no ad-hoc schema diffing.
// Non-blocking CONCURRENTLY performance indexes are intentionally run via the
// standalone one-shot `pnpm --filter @repo/api db:indexes` command so container
// startup never blocks on multi-minute index builds.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { backfillPendingProjectEditorTypes } from "./backfill-project-editor-types";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsFolder = path.resolve(__dirname, "../../drizzle");

async function main() {
  // Prefer unpooled direct Postgres URL in production when configured (recommended on Neon
  // for advisory locks and CONCURRENTLY index builds), never overriding test DB URLs.
  const databaseUrl =
    process.env.NODE_ENV === "test"
      ? process.env.DATABASE_URL
      : process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("[db:migrate] DATABASE_URL is not set");
    process.exit(1);
  }

  console.log(`[db:migrate] applying migrations from ${migrationsFolder}`);

  // Drizzle's migrator recommends max: 1 to avoid advisory-lock contention.
  // lock_timeout fails fast instead of piling up production locks if a long query holds a table;
  // statement_timeout: 0 avoids aborting legitimate DDL mid-flight.
  const client = postgres(databaseUrl, {
    max: 1,
    connect_timeout: 15,
    connection: {
      lock_timeout: 15_000,
      statement_timeout: 0,
    },
  });
  const db = drizzle(client);

  try {
    await migrate(db, { migrationsFolder });
    await backfillPendingProjectEditorTypes(client);
    console.log("[db:migrate] done");
  } catch (error) {
    console.error("[db:migrate] failed:", error);
    process.exit(1);
  } finally {
    await client.end({ timeout: 5 });
  }
}

main();
