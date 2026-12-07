import os from "node:os";
import path from "node:path";
import dotenv from "dotenv";
import { defineConfig } from "vitest/config";

import { workspace } from "./src/test/workspace-config";

// Load .env from current directory (apps/api/.env) before config is read
dotenv.config({ path: path.resolve(__dirname, ".env") });

// Opt in only tests that do not use the database or database test helpers.
// Database tests keep their per-test cleanup in an isolated worker database.
const unitTests = [
  "allowed-origins",
  "generated-image-upload",
  "composition-provenance",
  "compose-existing-image",
  "generation-output-moderation",
  "live-smoke-selection",
  "agent-image-resolver",
  "agent-model/remote-image-retry",
  "agent-model/anthropic-adapter",
  "agent-model/openai-responses-adapter",
  "local-date",
  "fal-ai-utils",
  "fal-ai-video-utils",
  "fal-expand-image",
  "generation-workflow-capabilities",
  "stripe-subscription-prices",
  "credit-history-filter",
  "email-risk",
  "generation-task-worker-logging",
  "provider-errors",
  "r2-read",
  "media-cover",
  "upload-video-cover",
  "generation-task-result-compat",
  "task-credit-receipt",
  "media-storage-normalize",
  "media-url",
  "generation-context-compiler",
  "generation-execution-engine",
  "generation-execution-spec",
  "generation-prompt-policy",
  "prompt-policy/nudity",
  "deepseek-prompt-moderation",
  "generation-video-validation",
  "provider-retry",
  "apimart-provider-http",
  "apimart-image-model-configs",
  "apimart-image-adapter",
  "apimart-video-adapter",
  "rate-limit",
  "signup-attribution",
  "pricing/quote-credits",
  "pricing/quote-credits-gpt2-auto",
  "pricing/quote-video-seedance",
  "byok-crypto",
  "byok-store",
  "s3-init",
].map((name) => `src/lib/${name}.test.ts`);
unitTests.push(
  "src/routes/agent/project-files.test.ts",
  "src/routes/agent/project-file-format.test.ts",
  "src/routes/agent/project-file-store.test.ts",
  "src/routes/agent/context-budget.test.ts",
  "src/routes/agent/tool-registry.test.ts",
  "src/routes/agent/image-inspection.test.ts",
  "src/routes/agent/image-measurement.test.ts",
  "src/routes/agent/generation-tool-guard.test.ts",
  "src/routes/agent/generation-copy-verifier.test.ts",
  "src/routes/agent/protocol-guard.test.ts",
  "src/routes/agent/trusted-tool-grounding.test.ts",
  "src/routes/agent/emit-action.test.ts",
  "src/routes/agent/exact-logo.test.ts",
  "src/routes/agent/deliverables/plan.test.ts",
  "src/routes/agent/logo-edit-dispatch.test.ts",
);
unitTests.push("src/routes/agent/web-search.test.ts");
unitTests.push("src/routes/agent/web-fetch.test.ts");
unitTests.push("src/routes/agent/web-research.test.ts");
unitTests.push("src/routes/agent/mastra-model.test.ts");
unitTests.push("src/routes/agent/mastra-runtime-error.test.ts");
unitTests.push("src/routes/agent/mastra-runtime-questions.test.ts");
unitTests.push("src/routes/agent/question-canvas-context.test.ts");
unitTests.push("src/routes/agent/question-client-delivery.test.ts");
unitTests.push(
  "src/routes/agent/image-edit-target.test.ts",
  "src/routes/agent/image-edit-decomposition.test.ts",
);
unitTests.push("src/routes/agent/prompt.test.ts");
unitTests.push("src/routes/agent/image-revisions.test.ts");
unitTests.push("src/routes/agent/generation-placeholders.test.ts");
unitTests.push("src/routes/agent/image-pins.test.ts");
unitTests.push("src/routes/ai-images/recognize-point.test.ts");
unitTests.push("src/routes/agent/skill-registry.test.ts");
unitTests.push("src/routes/agent/expand-script.test.ts");
unitTests.push("src/routes/agent/extract-assets.test.ts");
unitTests.push("src/routes/agent/generate-storyboard-table.test.ts");
unitTests.push("src/routes/agent/tool-handlers-model-preferences.test.ts");
unitTests.push("src/routes/agent/tool-handlers-reference-sizing.test.ts");
unitTests.push("src/routes/agent/decompose-intent.test.ts");
unitTests.push("src/routes/agent/runtime-steering.test.ts");
unitTests.push(
  "src/routes/agent/response-language.test.ts",
  "src/routes/agent/output-review.test.ts",
);
unitTests.push("src/routes/agent/flow-ai.test.ts");
unitTests.push("src/routes/byok.test.ts");
unitTests.push("src/routes/registration-attribution.test.ts");
unitTests.push("src/routes/payment-error-reporting.test.ts");
unitTests.push("src/routes/marketing-tools/internal-prompts.test.ts");
unitTests.push("src/lib/pdp-pack/prompt.test.ts");
unitTests.push("src/lib/pdp-pack/board-layout.test.ts");
unitTests.push("src/routes/marketing-tools/future-art.test.ts");
unitTests.push("src/routes/marketing-tools/retro-geometric-poster-recipe.test.ts");
unitTests.push("src/routes/marketing-tools/big-head-photo-recipe.test.ts");
unitTests.push("src/routes/marketing-tools/age-filter-prompts.test.ts");
unitTests.push("src/routes/marketing-tools/marketing-tool-policy.test.ts");
unitTests.push("src/routes/marketing-tools/kling-long-image-request.test.ts");

unitTests.push("src/test/workspace-config.test.ts", ...(workspace.unitTests ?? []));

const rollbackTests = ["src/routes/agent/reference-cards.test.ts"];

const defaultWorkers = Math.min(8, Math.max(4, os.availableParallelism()));
const workers = Number(process.env.API_TEST_WORKERS || defaultWorkers);
if (!Number.isSafeInteger(workers) || workers < 1)
  throw new Error("API_TEST_WORKERS must be a positive integer");
const databaseSetup = "./src/test/database-worker-setup.ts";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: unitTests,
          setupFiles: ["./src/test/unit-setup.ts"],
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
          name: "database",
          include: ["src/**/*.test.ts", ...(workspace.databaseIncludes ?? [])],
          exclude: [...unitTests, ...rollbackTests, ...(workspace.databaseExcludes ?? [])],
          globalSetup: ["./src/test/database-global-setup.ts"],
          sequence: { setupFiles: "list" },
          setupFiles: [databaseSetup, "./src/test/setup.ts"],
        },
      },
    ],
    testTimeout: 30000,
    hookTimeout: 30000,
    pool: "forks",
    maxWorkers: workers,
    env: {
      // Database projects replace this in their first setup file.
      DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:1/berryon_test",
      BETTER_AUTH_SECRET: "test-secret-key-at-least-32-characters-long",
      BETTER_AUTH_URL: "http://localhost:3000",
      AGENT_MODEL_PROTOCOL: "anthropic-messages",
      ANTHROPIC_API_KEY: "test-api-key",
      NODE_ENV: "test",
    },
  },
});
