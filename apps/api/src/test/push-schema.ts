#!/usr/bin/env tsx
// Prepares the test database from the schema, or checks reviewed migrations with --migrations.
// Mirrors what `drizzle-kit push` does for the dev DB, but targets
// TEST_DATABASE_URL (defaulting to berryon_test on the local docker instance).
// Invoked automatically before `test`/`test:run`/`test:coverage` so the test
// DB schema never drifts from schema.ts — the source of many spurious failures.

import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const apiRoot = path.resolve(__dirname, "../..");

const useMigrations = process.argv.includes("--migrations");

const testDbUrl =
  process.env.TEST_DATABASE_URL || "postgresql://postgres:postgres@localhost:5434/berryon_test";

console.log(`[db:push:test] syncing schema to ${maskUrl(testDbUrl)}`);

try {
  await resetTestSchema(testDbUrl);
  const args = useMigrations
    ? ["exec", "tsx", "src/db/migrate.ts"]
    : ["exec", "drizzle-kit", "push", "--force"];
  // Reuse the production migrator; running it twice also verifies the journal
  // prevents already-applied migrations from being executed again.
  for (let attempt = 0; attempt < (useMigrations ? 2 : 1); attempt++) {
    execFileSync("corepack", ["pnpm@12.5.1", ...args], {
      cwd: apiRoot,
      stdio: "inherit",
      env: { ...process.env, DATABASE_URL: testDbUrl, DATABASE_URL_UNPOOLED: "" },
    });
  }
} catch {
  console.error("[db:push:test] failed");
  process.exit(1);
}

function maskUrl(url: string): string {
  return url.replace(/:[^:@/]+@/, ":***@");
}

async function resetTestSchema(url: string) {
  assertTestDatabaseUrl(url);
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`;
    await sql`DROP SCHEMA IF EXISTS drizzle CASCADE`;
    await sql`CREATE SCHEMA public`;
  } finally {
    await sql.end();
  }
}

function assertTestDatabaseUrl(url: string) {
  const databaseName = new URL(url).pathname.replace(/^\//, "");
  if (databaseName !== "berryon_test") {
    throw new Error(`[db:push:test] refusing to reset non-test database "${databaseName}"`);
  }
}
