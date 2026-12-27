import os from "node:os";
import path from "node:path";
import dotenv from "dotenv";
import { defineConfig } from "vitest/config";

import { workspace } from "./src/test/workspace-config.ts";

// Load .env from current directory (apps/api/.env) before config is read
dotenv.config({ path: path.resolve(import.meta.dirname, ".env"), quiet: true });

// Opt in tests that do not touch the database or database test helpers.
// Database tests keep their per-test cleanup in an isolated worker database.
const unitTests = [
  "__tests__/r2-bucket-select",
  "__tests__/r2-request-deadline",
  "__tests__/turnstile-service",
  "agent-image-resolver",
  "agent-model/anthropic-adapter",
  "agent-model/anthropic-adapter-required-tool",
  "agent-model/anthropic-tools",
  "agent-model/factory",
  "agent-model/openai-responses-adapter",
  "agent-model/request",
  "allowed-origins",
  "apimart-image-adapter",
  "apimart-image-model-configs",
  "apimart-media-upload",
  "apimart-provider-http",
  "apimart-task-poll.property",
  "apimart-video-adapter",
  "byok-crypto",
  "byok-store",
  "cloud-security-loader",
  "deepseek-prompt-moderation",
  "email-risk",
  "fal-ai-utils",
  "fal-ai-video-utils",
  "fal-expand-image",
  "fal-media-download",
  "fal-submission-retry",
  "fal-video-frames.property",
  "fal-video-request",
  "generated-video-dimensions.property",
  "generation-execution-engine",
  "generation-execution-spec",
  "generation-output-moderation",
  "generation-prompt-policy",
  "generation-runtime-dispatch",
  "generation-task-result-compat",
  "generation-video-validation",
  "media-provider-coverage.property",
  "public-media-by-key",
  "generation-workflow-capabilities",
  "image-delivery",
  "internal-media/contracts",
  "internal-media/deliverable-render",
  "internal-media/layer-render",
  "internal-media/policy",
  "internal-media/processor",
  "internal-media/svg.property",
  "internal-media/video-cover",
  "internal-media/video-probe",
  "local-date",
  "local-workspace-login",
  "media-cover",
  "media-storage-normalize",
  "media-url",
  "nb3-svg-unpack",
  "pricing/quote",
  "pricing/quote-gpt2-auto",
  "pricing/quote-video-seedance",
  "pricing-tariffs-loader",
  "pricing-version",
  "provider-errors",
  "provider-retry",
  "r2-read",
  "rate-limit",
  "dev-s3-defaults",
  "s3-init",
  "security-policy-registry",
  "stripe-subscription-prices",
  "task-charge-receipt",
  "unpack-generated-artwork",
  "upload-video-cover",
].map((name) => `src/lib/${name}.test.ts`);

unitTests.push(
  "src/db/dev-preflight.test.ts",
  "src/middleware/cors.test.ts",
  "src/middleware/request-integrity.test.ts",
  "src/middleware/turnstile.test.ts",
  "src/routes/admin-agent-conversation-sanitizer.test.ts",
  "src/routes/admin-agent-conversation-sanitizer.property.test.ts",
  "src/routes/agent/context-budget.test.ts",
  "src/routes/agent/deliverables/plan.test.ts",
  "src/routes/agent/emit-action.test.ts",
  "src/routes/agent/flow-graph-session.test.ts",
  "src/routes/agent/flow-models.test.ts",
  "src/routes/agent/flow-prompt.test.ts",
  "src/routes/agent/flow-tools.test.ts",
  "src/routes/agent/generation-copy-verifier.test.ts",
  "src/routes/agent/generation-defaults.test.ts",
  "src/routes/agent/generation-placeholders.test.ts",
  "src/routes/agent/generation-tool-guard.test.ts",
  "src/routes/agent/image-measurement.test.ts",
  "src/routes/agent/mastra-model.test.ts",
  "src/routes/agent/mastra-research.property.test.ts",
  "src/routes/agent/mastra-runtime-error.test.ts",
  "src/routes/agent/output-review.test.ts",
  "src/routes/agent/poster-recipes.test.ts",
  "src/routes/agent/processor-retry-tracker.test.ts",
  "src/routes/agent/project-files.test.ts",
  "src/routes/agent/protocol-guard-post-action.test.ts",
  "src/routes/agent/protocol-guard.test.ts",
  "src/routes/agent/response-language.property.test.ts",
  "src/routes/agent/response-language.test.ts",
  "src/routes/agent/runtime-steering.test.ts",
  "src/routes/agent/text-only-step.property.test.ts",
  "src/routes/agent/tool-registry.test.ts",
  "src/routes/agent/tool-search.test.ts",
  "src/routes/agent/trusted-tool-grounding.test.ts",
  "src/routes/agent/web-research.test.ts",
  "src/routes/agent/web-search.test.ts",
  "src/routes/agent/inspiration.test.ts",
  "src/routes/assets/folder-tree.test.ts",
  "src/routes/byok.test.ts",
  "src/routes/internal-media.test.ts",
  "src/routes/marketing-tools/marketing-tool-policy.test.ts",
  "src/routes/pricing-tariffs.test.ts",
  "src/services/apimart-ai.service.test.ts",
  "src/services/composite-ai.service.test.ts",
  "src/services/fal-ai.service.test.ts",
  "src/test/workspace-config.test.ts",
  ...(workspace.unitTests ?? []),
);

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
      ANTHROPIC_API_KEY: "test-api-key",
      NODE_ENV: "test",
    },
  },
});
