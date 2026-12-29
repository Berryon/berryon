import os from "node:os";
import { defineConfig } from "vitest/config";

import { workspace } from "./src/test/workspace-config.ts";
import sharedUnitTests from "./unit-tests.json" with { type: "json" };

// unit-tests.json opts in tests that do not touch the database or database test helpers.
// Database tests keep their per-test cleanup in an isolated worker database.
const unitTests = [...sharedUnitTests, ...(workspace.unitTests ?? [])];

const rollbackTests = ["src/routes/agent/reference-cards.test.ts"];
const pgliteTests = [
  "src/db/pglite-driver.test.ts",
  "src/desktop-runtime.test.ts",
  "src/lib/desktop-ai-routing.test.ts",
  "src/lib/desktop-cloud-worker.test.ts",
];

const defaultWorkers = Math.min(4, os.availableParallelism());
const workers = Number(process.env.API_TEST_WORKERS || defaultWorkers);
if (!Number.isSafeInteger(workers) || workers < 1)
  throw new Error("API_TEST_WORKERS must be a positive integer");
const databaseSetup = "./src/test/database-worker-setup.ts";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    globalSetup: ["../../scripts/heavy-queue-vitest.mjs"],
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: unitTests,
          isolate: false,
          setupFiles: ["./src/test/fresh-file-setup.ts", "./src/test/unit-setup.ts"],
          sequence: { setupFiles: "list" },
        },
      },
      {
        extends: true,
        test: {
          name: "rollback-database",
          include: rollbackTests,
          fileParallelism: false,
          maxWorkers: 1,
          globalSetup: ["./src/test/database-global-setup.ts"],
          setupFiles: [databaseSetup],
        },
      },
      {
        extends: true,
        test: {
          name: "pglite",
          include: pgliteTests,
          isolate: true,
        },
      },
      {
        extends: true,
        test: {
          name: "database",
          include: ["src/**/*.test.ts", ...(workspace.databaseIncludes ?? [])],
          exclude: [
            ...unitTests,
            ...rollbackTests,
            ...pgliteTests,
            ...(workspace.databaseExcludes ?? []),
          ],
          globalSetup: ["./src/test/database-global-setup.ts"],
          sequence: { setupFiles: "list" },
          isolate: false,
          setupFiles: ["./src/test/fresh-file-setup.ts", databaseSetup, "./src/test/setup.ts"],
        },
      },
    ],
    testTimeout: 30000,
    hookTimeout: 30000,
    pool: "forks",
    execArgv: ["--max-old-space-size=1024"],
    maxWorkers: workers,
    env: {
      // Database projects replace this in their first setup file.
      DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:1/berryon_test",
      BETTER_AUTH_SECRET: "test-secret-key-at-least-32-characters-long",
      BETTER_AUTH_URL: "http://localhost:3000",
      ANTHROPIC_API_KEY: "test-api-key",
      NODE_ENV: "test",
      // Keys from a developer's .env would send mocked requests to real, paid providers.
      DOTENV_CONFIG_PATH: os.devNull,
    },
  },
});
