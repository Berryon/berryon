#!/usr/bin/env tsx
// Pushes the Drizzle schema to the test database.
// Mirrors what `drizzle-kit push` does for the dev DB, but targets
// TEST_DATABASE_URL (defaulting to berryon_test on the local docker instance).
// Invoked automatically before `test`/`test:run`/`test:coverage` so the test
// DB schema never drifts from schema.ts — the source of many spurious failures.

import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const apiRoot = path.resolve(__dirname, "../..");

const testDbUrl =
  process.env.TEST_DATABASE_URL ||
  "postgresql://postgres:postgres@localhost:5434/berryon_test";

console.log(`[db:push:test] syncing schema to ${maskUrl(testDbUrl)}`);

try {
  // drizzle.config.ts reads DATABASE_URL, so we override just for this call.
  // `--force` skips the interactive "this will delete data" prompt — the test
  // DB is throwaway so we don't care about destructive changes.
  execFileSync("pnpm", ["exec", "drizzle-kit", "push", "--force"], {
    cwd: apiRoot,
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: testDbUrl,
    },
  });
} catch {
  console.error("[db:push:test] failed");
  process.exit(1);
}

function maskUrl(url: string): string {
  return url.replace(/:[^:@/]+@/, ":***@");
}
