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
    console.log("[db:migrate] done");
  } catch (error) {
    console.error("[db:migrate] failed:", error);
    process.exit(1);
  } finally {
    await client.end({ timeout: 5 });
  }
}

main();
