#!/usr/bin/env tsx
// Runs pending Drizzle migrations against DATABASE_URL (postgres.js) or PGlite.
// Invoked by the production start_command before the app boots, locally via
// `pnpm db:migrate`, or in-process by the desktop host via `runMigrations()`.

import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { backfillPendingProjectEditorTypes } from "./backfill-project-editor-types";
import { getPgliteClient, initDatabase, isPgliteDriver } from "./index";
import { createPgliteSqlTag, runPgliteMigrations } from "./pglite-driver";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const defaultMigrationsFolder = path.resolve(__dirname, "../../drizzle");

export async function runMigrations(options: { migrationsFolder?: string } = {}): Promise<void> {
  const migrationsFolder = options.migrationsFolder ?? defaultMigrationsFolder;

  if (isPgliteDriver()) {
    await initDatabase();
    const client = getPgliteClient();
    if (!client) {
      throw new Error("[db:migrate] PGlite client is unavailable");
    }
    console.log(`[db:migrate] applying PGlite migrations from ${migrationsFolder}`);
    const result = await runPgliteMigrations(client, migrationsFolder);
    await backfillPendingProjectEditorTypes(createPgliteSqlTag(client));
    console.log(`[db:migrate] PGlite done (applied=${result.applied}, skipped=${result.skipped})`);
    return;
  }

  // Prefer unpooled direct Postgres URL in production when configured (recommended on Neon
  // for advisory locks and CONCURRENTLY index builds), never overriding test DB URLs.
  const databaseUrl =
    process.env.NODE_ENV === "test"
      ? process.env.DATABASE_URL
      : process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("[db:migrate] DATABASE_URL is not set");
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
  } finally {
    await client.end({ timeout: 5 });
  }
}

const isDirectEntry =
  process.argv[1] !== undefined &&
  process.env.BERRYON_DISABLE_AUTOSTART !== "true" &&
  /^migrate\.[cm]?[jt]s$/.test(path.basename(process.argv[1])) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectEntry) {
  runMigrations().catch((error) => {
    console.error("[db:migrate] failed:", error);
    process.exit(1);
  });
}
