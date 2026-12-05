/** biome-ignore-all lint/suspicious/noUndeclaredEnvVars: Direct CI/local verification command. */
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, extname, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  changedFiles,
  classifyChanges,
  getWebCheckScope,
  isWebLintTool,
  packageFiles,
  packageName,
  relativePackageFiles,
} from "./ci-scope.mjs";
import { getWebTestIndex, selectWebTests, WEB_ROUTE_SMOKE_TESTS } from "./web-test-selection.mjs";

const VITEST_PACKAGES = new Set([
  "packages/generation-core",
  "packages/shared",
  "apps/media-processor",
  "apps/generation-runtime",
  "apps/api",
  "apps/worker",
]);
const WEB_ROUTE_TESTS = [
  ...WEB_ROUTE_SMOKE_TESTS,
  ...["agent-panel", "decompose", "layer-agent", "edit-text"].map(
    (name) => `src/pages/dev/${name}-lab.test.ts`,
  ),
];
const WEB_REVIEW_TESTS = [
  "src/lib/review-presence-people.test.ts",
  "src/lib/review-cursor.test.ts",
  "src/lib/review-sync-state.test.ts",
  "src/lib/review-geometry.test.ts",
  "src/lib/review-anchors.test.ts",
  "src/components/review/review-document.test.ts",
];
const WEB_BUILD_TEST_MAP = new Map([
  ...[
    "src/pages/public/home.tsx",
    "src/components/public/home-pricing-summary.tsx",
    "marketing/data/locales/home-pricing.ts",
  ].map((file) => [
    file,
    [
      "src/components/public/home-pricing-summary.test.ts",
      "marketing/data/home-canvas.test.ts",
      "marketing/data/home-tools.test.ts",
    ],
  ]),
  ...["src/App.tsx", "src/lib/app-route-config.ts", "src/lib/routes.ts"].map((file) => [
    file,
    WEB_ROUTE_TESTS,
  ]),
  ...[
    "Caddyfile",
    "public/_redirects",
    "scripts/generate-hosting.mjs",
    "scripts/check-hosting.mjs",
    "src/lib/hosting-config.ts",
  ].map((file) => [file, ["src/lib/hosting-redirects.test.ts"]]),
  ["public-routes.ts", [...WEB_ROUTE_SMOKE_TESTS]],
  [
    "src/marketing.css",
    [
      "marketing/components/marketing/public-generator-contracts.test.ts",
      "marketing/components/marketing/marketing-tool-presentation.test.tsx",
    ],
  ],
  ...[
    "src/components/review/review-presence.tsx",
    "src/components/review/review-presence-avatars.tsx",
    "src/components/review/owner-review-controls.tsx",
    "src/pages/review/index.tsx",
    "src/hooks/use-project-review.ts",
    "src/lib/review-presence-people.ts",
    "src/lib/review-cursor.ts",
    "src/locales/en/review.ts",
    "src/locales/zh-CN/review.ts",
  ].map((file) => [file, WEB_REVIEW_TESTS]),
]);
const WEB_FOCUSED_TEST_MAP = new Map([
  ...WEB_BUILD_TEST_MAP,
  [
    "marketing/data/browser-image-tool-pages-core.ts",
    ["src/pages/public/image-resizer.test.tsx", "src/pages/public/webp-to-jpg.test.tsx"],
  ],
  [
    "src/components/public/seedream-proof-thumbnail.tsx",
    ["src/pages/public/seedream-5-lite.test.tsx", "src/pages/public/seedream-5-pro.test.tsx"],
  ],
  ["src/lib/image-upload-file.ts", ["src/lib/image-upload-file.test.ts"]],
  ["src/lib/marketing-tool-client.ts", ["src/lib/marketing-tool-client.test.ts"]],
  ["src/lib/first-purchase.ts", ["src/lib/first-purchase.test.ts"]],
  ["scripts/indexnow-submit.ts", ["src/lib/indexnow.test.ts"]],
  [
    "src/stores/use-recharge-store.ts",
    ["src/lib/first-purchase.test.ts", "src/components/common/recharge-dialog-measurement.test.ts"],
  ],
  [
    "src/components/common/recharge-dialog.tsx",
    [
      "src/components/common/recharge-dialog.test.ts",
      "src/components/common/recharge-dialog-measurement.test.ts",
    ],
  ],
  [
    "marketing/lib/marketing-analytics.ts",
    [
      "marketing/lib/marketing-analytics.test.ts",
      "marketing/components/marketing/useMarketingToolAnalytics.test.ts",
      "src/components/common/recharge-dialog-measurement.test.ts",
    ],
  ],
  [
    "marketing/components/marketing/marketing-tool-reference-image.ts",
    ["marketing/components/marketing/marketing-tool-reference-image.test.ts"],
  ],
  [
    "marketing/components/marketing/FixedImageOperationTool.tsx",
    ["marketing/components/marketing/marketing-tool-reference-image.test.ts"],
  ],
  [
    "marketing/components/marketing/MarketingToolRunner.tsx",
    [
      "marketing/components/marketing/marketing-tool-reference-image.test.ts",
      "marketing/components/marketing/thumbnail-reference.test.ts",
      "marketing/components/marketing/marketing-first-creation.test.ts",
      "marketing/components/marketing/marketing-auth-refresh.test.ts",
      "marketing/components/marketing/marketing-verification-timeout.test.ts",
    ],
  ],
  [
    "marketing/components/marketing/use-marketing-generation-task.ts",
    [
      "marketing/components/marketing/Magi2Generator.test.ts",
      "marketing/components/marketing/MarketingVideoGenerator.test.ts",
      "marketing/components/marketing/public-generator-contracts.test.ts",
    ],
  ],
  [
    "marketing/components/marketing/MarketingVideoGenerator.tsx",
    [
      "marketing/components/marketing/Magi2Generator.test.ts",
      "marketing/components/marketing/MarketingVideoGenerator.test.ts",
      "marketing/components/marketing/public-generator-contracts.test.ts",
    ],
  ],
  [
    "marketing/components/marketing/video-capability-request.ts",
    [
      "marketing/components/marketing/Magi2Generator.test.ts",
      "marketing/components/marketing/MarketingVideoGenerator.test.ts",
      "marketing/components/marketing/video-capability-request.test.ts",
    ],
  ],
  [
    "src/components/public/public-frame-pair-picker.tsx",
    ["marketing/components/marketing/Magi2Generator.test.ts", "src/pages/public/magi-2.test.tsx"],
  ],
  [
    "src/components/public/public-reference-media-dock.tsx",
    [
      "marketing/components/marketing/Magi2Generator.test.ts",
      "src/components/public/model-generator.test.ts",
      "src/pages/public/ai-dance-generator.test.tsx",
    ],
  ],
  [
    "src/components/public/public-model-generator.tsx",
    [
      "src/components/public/model-generator.test.ts",
      "marketing/components/marketing/Magi2Generator.test.ts",
      "marketing/components/marketing/public-generator-contracts.test.ts",
    ],
  ],
  [
    "src/components/public/public-model-generator-shell.tsx",
    [
      "src/components/public/model-generator.test.ts",
      "marketing/components/marketing/Magi2Generator.test.ts",
      "marketing/components/marketing/public-generator-contracts.test.ts",
    ],
  ],
  [
    "marketing/components/marketing/MarketingStyleTryout.tsx",
    [
      "marketing/components/marketing/MarketingStyleTryout.test.ts",
      "marketing/components/marketing/public-generator-contracts.test.ts",
    ],
  ],
  [
    "marketing/data/models.ts",
    ["marketing/components/marketing/public-generator-contracts.test.ts"],
  ],
  [
    "marketing/data/tools.ts",
    ["marketing/components/marketing/public-generator-contracts.test.ts"],
  ],
  [
    "src/components/public/model-generator.tsx",
    [
      "src/components/public/model-generator.test.ts",
      "marketing/components/marketing/public-generator-contracts.test.ts",
    ],
  ],
  [
    "src/components/public/image-to-prompt-tool.tsx",
    ["marketing/components/marketing/thumbnail-reference.test.ts"],
  ],
  [
    "src/components/public/layerize-interactive-tool.tsx",
    ["src/components/public/layerize-interactive-tool.test.ts"],
  ],
  [
    "src/components/canvas/reference-image-upload.ts",
    ["src/components/canvas/reference-image-upload.test.ts"],
  ],
  [
    "src/components/canvas/chat-panel-composer.tsx",
    [
      "src/components/canvas/reference-image-upload.test.ts",
      "src/components/canvas/first-purchase-submission.test.ts",
      "src/lib/image-upload-file.test.ts",
    ],
  ],
  ["src/lib/canvas-upload-handler.ts", ["src/lib/canvas-upload-handler.test.ts"]],
  ["src/stores/upload-slice.ts", ["src/stores/upload-slice.test.ts"]],
  ["src/pages/home/home-reference-upload.ts", ["src/pages/home/home-reference-upload.test.ts"]],
  [
    "src/pages/home/home-page-content.tsx",
    ["src/pages/home/home-reference-upload.test.ts", "src/pages/home/home-auth-state.test.ts"],
  ],
  ["src/pages/home/home-prompt-panel.tsx", ["src/pages/home/home-prompt-panel.test.ts"]],
  ["src/components/assets/asset-upload.tsx", ["src/components/assets/asset-upload.test.ts"]],
]);
const API_IMAGE_CONTEXT_EVAL_INPUTS = new Set([
  "apps/api/scripts/agent-image-context-eval-fixtures.ts",
  "apps/api/scripts/agent-image-context-eval.config.ts",
  "apps/api/src/routes/agent/agent-image-context-eval.test.ts",
]);
// One-off asset/eval scripts only carry generated proof URLs or sample fixtures; a URL-domain
// pass does not need an API test selection for them.
const API_NON_PRODUCT_SCRIPT_INPUTS = new Set([
  "apps/api/scripts/check-apimart-adapter-fixtures.ts",
  "apps/api/scripts/generate-christmas-photo-proofs.ts",
  "apps/api/scripts/generate-filter-proofs.ts",
  "apps/api/scripts/generate-hotel-lobby-proofs.ts",
  "apps/api/scripts/generate-santa-camera-proofs.ts",
  "apps/api/scripts/publish-marketing-assets.ts",
  "apps/api/scripts/publish-web-assets.ts",
  "apps/api/src/routes/explore/explore-test-helpers.ts",
  "apps/api/src/routes/marketing-tools/index.test-helpers.ts",
  "apps/api/src/test/media-fixtures.ts",
  "apps/api/src/test/mocks.ts",
  "apps/api/src/test/moodboard-fixtures.ts",
  "apps/api/scripts/test-deepseek-mastra.ts",
  "apps/api/scripts/upload-verify-shots.ts",
]);
const API_FOCUSED_TEST_MAP = new Map([
  ["scripts/agent-journey-evidence.ts", ["src/routes/agent/agent-journey-evidence.test.ts"]],
  ["scripts/agent-eval-splits.ts", ["src/routes/agent/agent-eval-splits.test.ts"]],
  ["scripts/agent-flow-scenarios.ts", ["src/routes/agent/agent-eval-splits.test.ts"]],
  ["scripts/agent-flow-lark-export.ts", ["src/routes/agent/agent-flow-lark-export.test.ts"]],
  ["scripts/test-agent-flow.ts", ["src/routes/agent/agent-eval-splits.test.ts"]],
  [
    "scripts/backfill-video-covers.ts",
    [
      "src/lib/media-cover.test.ts",
      "src/lib/upload-video-cover.test.ts",
      "src/lib/backfill-video-cover-selection.test.ts",
    ],
  ],
  ["scripts/generate-dreamcore-proofs.ts", ["src/routes/marketing-tools/internal-prompts.test.ts"]],
  [
    "scripts/generate-product-and-restoration-proofs.ts",
    ["src/routes/marketing-tools/internal-prompts.test.ts"],
  ],
  [
    "scripts/generate-hair-color-proofs.ts",
    ["src/routes/marketing-tools/internal-prompts.test.ts"],
  ],
  ["scripts/generate-dance-proofs.ts", ["src/routes/marketing-tools/index.test.ts"]],
  ["scripts/migrate-media-bucket.ts", ["src/lib/media-cover.test.ts"]],
  ["scripts/apply-r2-lifecycle.ts", ["src/lib/media-cover.test.ts"]],
  ...[
    "agent-question-context",
    "agent-question-journey.test-helpers",
    "question-continuation",
    "questions",
  ].map((name) => [
    `src/routes/agent/${name}.ts`,
    ["src/routes/agent/agent-question-journey.test.ts"],
  ]),
  ["src/routes/agent/image-edit-uploads.ts", ["src/routes/agent/image-edit-target.test.ts"]],
  [
    "src/routes/agent/mastra-question-storage.ts",
    ["src/routes/agent/agent-question-persistence.test.ts"],
  ],
  ["src/routes/agent/mastra-question.ts", ["src/routes/agent/mastra-runtime-questions.test.ts"]],
  [
    "src/routes/agent/decomposition-availability.ts",
    ["src/routes/agent/agent-bria-journey.test.ts"],
  ],
  [
    "src/routes/agent/generation-task-context.ts",
    ["src/routes/agent/chat-generation-task-context.test.ts"],
  ],
  ["src/index.ts", ["src/health.test.ts", "src/routes/project-review/project-review.test.ts"]],
  [
    "src/lib/credit-allowance-service.ts",
    [
      "src/lib/__tests__/ensure-daily-granted.test.ts",
      "src/lib/__tests__/reserve-refund-credits.test.ts",
    ],
  ],
  ...["index", "helpers", "sync", "document", "invitations", "manage", "comments"].map((name) => [
    `src/routes/project-review/${name}.ts`,
    ["src/routes/project-review/project-review.test.ts"],
  ]),
  ["src/lib/project-review-invitations.ts", ["src/routes/project-review/project-review.test.ts"]],
  ...["registration-email-policy", "transactional-email"].map((name) => [
    `src/lib/${name}.ts`,
    ["src/lib/email-risk.test.ts"],
  ]),
  ["src/middleware/rate-limit.ts", ["src/lib/rate-limit.test.ts"]],
  ["src/routes/ai-images/helpers.ts", ["src/routes/projects.test.ts"]],
  ["src/routes/ai-images/history.ts", ["src/routes/project-review/project-review.test.ts"]],
  [
    "src/lib/agent-model/mastra-model.ts",
    ["src/routes/agent/mastra-model.test.ts", "src/lib/deepseek-prompt-moderation.test.ts"],
  ],
  // Source removed in this branch; keep the scope gate focused on the replacement quota specs.
  ["src/routes/upload-storage-quota.ts", ["src/routes/assets/canvas-quota.test.ts"]],
  // Removed legacy payment-notification modules: keep the changed-source scope gate focused on
  // the surviving runtime-dispatch contract instead of requiring tests for deleted files.
  [
    "src/lib/payment-notifications/feishu.ts",
    ["src/lib/payment-notifications/runtime-dispatch.test.ts"],
  ],
  [
    "src/lib/payment-notifications/worker.ts",
    ["src/lib/payment-notifications/runtime-dispatch.test.ts"],
  ],
  ["src/worker.ts", ["src/lib/payment-notifications/runtime-dispatch.test.ts"]],
  ["src/lib/library-scope.ts", ["src/routes/assets/team-scope.test.ts"]],
  ["src/lib/r2.ts", ["src/lib/media-upload-service.test.ts"]],
  ["src/lib/media-resource-access.ts", ["src/lib/media-upload-service.test.ts"]],
  [
    "src/routes/assets/index.ts",
    ["src/routes/assets/list.test.ts", "src/routes/assets/crud.test.ts"],
  ],
  [
    "src/lib/generation-types.ts",
    ["src/lib/fal-task-runner.test.ts", "src/services/composite-ai.service.test.ts"],
  ],
  ["src/lib/apimart-video-request.ts", ["src/lib/apimart-video-adapter.test.ts"]],
  [
    "src/lib/apimart-moderation.ts",
    ["src/lib/generation-prompt-moderation.test.ts", "src/lib/generation-media-moderation.test.ts"],
  ],
  ["src/lib/generation-content-escalation.ts", ["src/lib/generation-content-security.test.ts"]],
  [
    "src/lib/generation-task-retry-service.ts",
    [
      "src/lib/generation-content-security.test.ts",
      "src/lib/generation-task-workflow-submission.test.ts",
      "src/lib/generation-task-retry-routing.test.ts",
    ],
  ],
  ...["child-safety-words", "child-safety", "words"].map((name) => [
    `src/lib/prompt-policy/${name}.ts`,
    ["src/lib/generation-prompt-policy.test.ts"],
  ]),
  [
    "src/routes/stripe-webhook-processing.ts",
    [
      "src/routes/webhooks.test.ts",
      "src/routes/stripe-webhook-recovery.test.ts",
      "src/routes/payment-notification-webhooks.test.ts",
    ],
  ],
  [
    "src/lib/generation-task-finalization.ts",
    [
      "src/lib/generation-task-refund.test.ts",
      "src/lib/generation-task-service.test.ts",
      "src/lib/layerize-billing-lifecycle.test.ts",
    ],
  ],
  ["src/routes/agent/canvas-action-ack-wait.ts", ["src/routes/agent/actions.test.ts"]],
  ...["steer", "agent-steering-controller", "agent-steering-persistence"].map((name) => [
    `src/routes/agent/${name}.ts`,
    ["src/routes/agent/agent-steering.test.ts"],
  ]),
  [
    "src/routes/agent/index.ts",
    ["src/routes/agent/agent-steering.test.ts", "src/routes/agent/chat-runtime-events.test.ts"],
  ],
  [
    "src/lib/agent-model/types.ts",
    [
      "src/lib/agent-model/anthropic-adapter.test.ts",
      "src/lib/agent-model/openai-responses-adapter.test.ts",
    ],
  ],
  ...["mastra-runtime-types", "mastra-runtime-recovery"].map((name) => [
    `src/routes/agent/${name}.ts`,
    ["src/routes/agent/runtime-steering.test.ts"],
  ]),
  [
    "src/routes/agent/image-reference-sizing.ts",
    [
      "src/routes/agent/image-inspection.test.ts",
      "src/routes/agent/tool-handlers-reference-sizing.test.ts",
    ],
  ],
  ["src/routes/agent/prompt-task-guidance.ts", ["src/routes/agent/prompt-reference-facts.test.ts"]],
  [
    "src/routes/agent/model-request.ts",
    ["src/routes/agent/prompt-reference-facts.test.ts", "src/routes/agent/prompt.test.ts"],
  ],
  [
    "src/routes/agent/prompt-messages.ts",
    ["src/routes/agent/prompt-reference-facts.test.ts", "src/routes/agent/prompt.test.ts"],
  ],
  ["src/routes/agent/tool-definitions.ts", ["src/routes/agent/tool-registry.test.ts"]],
  ["src/routes/agent/tool-registry-models.ts", ["src/routes/agent/tool-registry.test.ts"]],
  ["src/routes/agent/tools.ts", ["src/routes/agent/tool-registry.test.ts"]],
  [
    "src/routes/agent/assistant-action-segments.ts",
    ["src/routes/agent/web-search.test.ts", "src/routes/agent/web-fetch.test.ts"],
  ],
  ["src/routes/agent/tool-execution.ts", ["src/routes/agent/emit-action.test.ts"]],
  ["src/lib/generation-task-resubmission.ts", ["src/lib/generation-video-validation.test.ts"]],
  ["src/lib/generation-task-service-helpers.ts", ["src/lib/generation-video-validation.test.ts"]],
  ["scripts/generate-marketing-assets.ts", ["src/routes/marketing-tools/internal-prompts.test.ts"]],
  [
    "scripts/generate-retro-poster-proofs.ts",
    ["src/routes/marketing-tools/retro-geometric-poster-recipe.test.ts"],
  ],
  [
    "scripts/generate-big-head-photo-proofs.ts",
    ["src/routes/marketing-tools/big-head-photo-recipe.test.ts"],
  ],
  [
    "scripts/generate-style-pair-proofs.ts",
    ["src/routes/marketing-tools/internal-prompts.test.ts"],
  ],
  ["scripts/pdp-packs/generate.ts", ["src/lib/pdp-pack/prompt.test.ts"]],
  ["scripts/pdp-packs/qa.ts", ["src/lib/pdp-pack/prompt.test.ts"]],
  ["scripts/pdp-packs/board.ts", ["src/lib/pdp-pack/board-layout.test.ts"]],
  ["src/lib/pdp-pack/ceramic-dripper.ts", ["src/lib/pdp-pack/prompt.test.ts"]],
  ["src/lib/pdp-pack/packs.ts", ["src/lib/pdp-pack/prompt.test.ts"]],
  [
    "src/routes/marketing-tools/generation-prompts.ts",
    [
      "src/routes/marketing-tools/retro-geometric-poster-recipe.test.ts",
      "src/routes/marketing-tools/future-art.test.ts",
    ],
  ],
  [
    "src/routes/marketing-tools/future-art-recipe.ts",
    ["src/routes/marketing-tools/future-art.test.ts"],
  ],
  [
    "scripts/generate-seedream-5-lite-proofs.ts",
    ["src/routes/marketing-tools/internal-prompts.test.ts"],
  ],
  [
    "scripts/generate-megastructure-proofs.ts",
    ["src/routes/marketing-tools/internal-prompts.test.ts"],
  ],
  [
    "scripts/generate-megalophobia-pictures-proofs.ts",
    ["src/routes/marketing-tools/internal-prompts.test.ts"],
  ],
  ["scripts/generate-gpt-image-2-6-motion.ts", ["src/routes/marketing-tools/index.test.ts"]],
  ["scripts/generate-gpt-image-2-6-proofs.ts", ["src/routes/marketing-tools/index.test.ts"]],
  ["scripts/generate-hotel-lobby-proofs.ts", ["src/routes/marketing-tools/index.test.ts"]],
  ["scripts/generate-santa-camera-proofs.ts", ["src/routes/marketing-tools/video.test.ts"]],
  ["scripts/generate-trend-proofs.ts", ["src/routes/marketing-tools/index.test.ts"]],
  // The live APIMart smoke and the release-notification sender are operator wrappers around
  // code that already has focused specs; point the scope gate at those specs.
  [
    "scripts/smoke-apimart-live.ts",
    ["src/lib/apimart-image-adapter.test.ts", "src/lib/live-smoke-selection.test.ts"],
  ],
  [
    "scripts/notifications/send-release.ts",
    [
      "src/lib/notifications/releases/seedream-5-5.test.ts",
      "src/lib/notifications/releases/layerize.test.ts",
      "src/lib/notifications/releases/seedance-2-5-flash.test.ts",
    ],
  ],
]);

function biomeFiles(files) {
  return files.filter(
    (file) =>
      existsSync(file) &&
      /\.(?:[cm]?[jt]sx?|jsonc?|css|graphql|gql)$/.test(file) &&
      !file.includes("/drizzle/meta/"),
  );
}

function isApiDatabaseInfrastructure(file) {
  return /^apps\/api\/(?:vitest\.config\.ts|drizzle\/.*|drizzle\.config\.ts|src\/db\/(?:schema(?:-[^/]+)?|migrate)\.ts|src\/test\/(?:setup|push-schema)\.ts)$/.test(
    file,
  );
}

function isApiUnitInfrastructure(file) {
  return /^(?:apps\/api\/(?:package\.json|vitest\.config\.ts|src\/test\/unit-setup\.ts)|package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml)$/.test(
    file,
  );
}

function isGlobalDependencyInput(file) {
  return /^(?:package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.nvmrc|turbo\.json)$/.test(file);
}

function isRuntimeFullSuiteInput(file) {
  return (
    file === "apps/generation-runtime/package.json" ||
    file === "apps/generation-runtime/vitest.config.ts"
  );
}

export function selectApiTests(files, specifications) {
  if (files.some(isApiDatabaseInfrastructure))
    return [{ path: "src/health.test.ts", project: "database" }];

  const changedTests = new Set(
    files
      .filter((file) => file.startsWith("apps/api/") && /\.test\.[cm]?[jt]sx?$/.test(file))
      .map((file) => relative("apps/api", file)),
  );
  const sources = files
    .filter(
      (file) =>
        file.startsWith("apps/api/") &&
        /\.[cm]?[jt]sx?$/.test(file) &&
        !/\.test\.[cm]?[jt]sx?$/.test(file),
    )
    .map((file) => {
      const path = relative("apps/api", file);
      return { directory: dirname(path), path, stem: basename(file, extname(file)) };
    });
  const mappedTests = new Set(
    sources.flatMap((source) => API_FOCUSED_TEST_MAP.get(source.path) ?? []),
  );
  const matchesSource = (test, source) => {
    const testDirectory = dirname(test.path);
    return (
      (API_FOCUSED_TEST_MAP.get(source.path)?.includes(test.path) ?? false) ||
      ((testDirectory === source.directory || testDirectory === `${source.directory}/__tests__`) &&
        (basename(test.path).startsWith(`${source.stem}.`) ||
          basename(test.path).startsWith(`${source.stem}-`)))
    );
  };
  const unfocused = sources.filter(
    (source) =>
      specifications.length && !specifications.some((test) => matchesSource(test, source)),
  );
  if (unfocused.length) {
    console.warn(
      `No focused API spec for ${unfocused.map((source) => source.path).join(", ")}. Running all ${specifications.length} related specs.`,
    );
  }
  const sameStem = (test) => sources.some((source) => matchesSource(test, source));
  const priority = (test) => {
    if (changedTests.has(test.path)) return 0;
    if (mappedTests.has(test.path)) return 1;
    if (sameStem(test)) return 2;
    if (test.project === "unit") return 3;
    return 4;
  };

  // API aggregators can pull in over 100 DB specs. When every source has focused coverage,
  // keep the focused and changed specs plus all related unit specs.
  const selected = [...specifications]
    .filter((test) => unfocused.length > 0 || priority(test) < 4)
    .sort((left, right) => priority(left) - priority(right) || left.path.localeCompare(right.path));
  return selected;
}

export function partitionApiInputs(inputs) {
  const hasDatabaseInfrastructure = inputs.some(isApiDatabaseInfrastructure);
  return {
    related: inputs.filter(
      (file) =>
        !isApiDatabaseInfrastructure(file) &&
        !isApiUnitInfrastructure(file) &&
        !API_IMAGE_CONTEXT_EVAL_INPUTS.has(file) &&
        !API_NON_PRODUCT_SCRIPT_INPUTS.has(file),
    ),
    seed: hasDatabaseInfrastructure ? [{ path: "src/health.test.ts", project: "database" }] : [],
  };
}

async function discoverRelatedTests(path, related) {
  const root = resolve(path);
  const require = createRequire(resolve(root, "package.json"));
  const { createVitest } = await import(pathToFileURL(require.resolve("vitest/node")));
  const previousWarning = process.env.VITE_CONFIG_NATIVE_IGNORE_WARNING;
  process.env.VITE_CONFIG_NATIVE_IGNORE_WARNING = "true";
  const vitest = await createVitest(
    "test",
    {
      passWithNoTests: true,
      related: related.map((file) => resolve(file)),
      root,
      run: true,
      watch: false,
    },
    { logLevel: "silent" },
  );
  try {
    const specifications = await vitest.getRelevantTestSpecifications();
    return specifications.map((specification) => ({
      path: relative(root, specification.moduleId),
      project: String(specification.project.name || "database"),
    }));
  } finally {
    await vitest.close();
    if (previousWarning === undefined) delete process.env.VITE_CONFIG_NATIVE_IGNORE_WARNING;
    else process.env.VITE_CONFIG_NATIVE_IGNORE_WARNING = previousWarning;
  }
}

async function discoverApiTests(files) {
  const inputs = packageFiles(files, "apps/api");
  if (!inputs.length) return [];
  const { related: candidates, seed } = partitionApiInputs(inputs);
  const related = candidates.filter(existsSync);
  if (!related.length) return seed;
  const selected = selectApiTests(related, await discoverRelatedTests("apps/api", related));
  return [
    ...new Map(
      [...seed, ...selected].map((test) => [`${test.project}:${test.path}`, test]),
    ).values(),
  ];
}

export async function discoverRuntimeTests(files) {
  if (files.some(isGlobalDependencyInput) || files.some(isRuntimeFullSuiteInput)) return [];
  const related = packageFiles(files, "apps/generation-runtime").filter(existsSync);
  if (!related.length) return [];
  return (await discoverRelatedTests("apps/generation-runtime", related)).map((test) => test.path);
}

function structuralCommands(files, release = false) {
  const commands = [];
  if (
    files.some((file) =>
      /^(?:package\.json|zeabur\.json|zbpack\.(?:api|web)\.json|apps\/api\/Dockerfile|apps\/web\/(?:Caddyfile|package\.json|public\/(?:robots\.txt|_headers|_redirects))|scripts\/(?:check-domain-config|cloudflare-redirect-worker)(?:\.test)?\.(?:ts|mjs|js)|scripts\/cloudflare-redirect-worker\.wrangler\.toml)$/.test(
        file,
      ),
    )
  )
    commands.push(["check:domain-config"]);
  if (files.some((file) => file.startsWith("apps/generation-runtime/")))
    commands.push(["check:generation-runtime-boundary"]);
  if (release) return commands;
  if (files.some((file) => /^(?:apps\/|packages\/|scripts\/check-repo-invariants)/.test(file)))
    commands.push(["check:invariants"]);
  if (files.some((file) => file.startsWith("apps/web/src/")))
    commands.push(["check:cdn-image"], ["check:shape-meta"]);
  if (files.some((file) => file.startsWith("apps/web/"))) commands.push(["check:ui-primitives"]);
  return commands;
}

function rootTestCommands(files) {
  const tests = [];
  if (
    files.some((file) =>
      /^scripts\/cloudflare-redirect-worker(?:\.js|\.test\.mjs|\.wrangler\.toml)$/.test(file),
    )
  )
    tests.push("scripts/cloudflare-redirect-worker.test.mjs");
  if (files.some((file) => /^scripts\/check-pnpm-version(?:\.test)?\.ts$/.test(file)))
    tests.push("scripts/check-pnpm-version.test.ts");
  if (
    files.some((file) =>
      /^(?:scripts\/(?:ci-(?:scope|check)|web-test-selection)(?:\.test)?\.mjs|\.github\/workflows\/(?:quality|nightly-web|visual-evidence)\.yml)$/.test(
        file,
      ),
    )
  )
    tests.push(
      "scripts/ci-scope.test.mjs",
      "scripts/ci-check.test.mjs",
      "scripts/web-test-selection.test.mjs",
    );
  if (
    files.some((file) =>
      /^(?:scripts\/(?:(?:production-release|publish-production)(?:\.test)?\.(?:mjs|sh)|production-release-(?:cors|workflow)\.test\.mjs|cloudflare-redirect-worker(?:\.js|\.test\.mjs|\.wrangler\.toml))|\.github\/workflows\/publish-production\.yml)$/.test(
        file,
      ),
    )
  )
    tests.push("scripts/publish-production.test.mjs");
  const commands = tests.length ? [["exec", "node", "--test", ...tests]] : [];
  if (files.some((file) => /^scripts\/check-repo-invariants(?:\.test)?\.ts$/.test(file)))
    commands.push([
      "exec",
      "node",
      "--import",
      "tsx",
      "--test",
      "scripts/check-repo-invariants.test.ts",
    ]);
  if (files.some((file) => /^scripts\/check-pr-deletions(?:\.test)?\.ts$/.test(file)))
    commands.push([
      "exec",
      "node",
      "--import",
      "tsx",
      "--test",
      "scripts/check-pr-deletions.test.ts",
    ]);
  if (
    files.some((file) =>
      /^apps\/api\/(?:scripts\/publish-web-assets(?:\.test)?\.ts|src\/lib\/r2\.ts)$/.test(file),
    )
  )
    commands.push([
      "--filter",
      "@repo/api",
      "exec",
      "node",
      "--import",
      "tsx",
      "--test",
      "--test-force-exit",
      "scripts/publish-web-assets.test.ts",
    ]);
  return commands;
}

function typecheckCommands(packages) {
  const commands = [];
  for (const path of packages) {
    const name = packageName(path);
    const pkg = ["--filter", `@repo/${name}`];
    if (name === "web") {
      commands.push([...pkg, "exec", "react-router", "typegen"]);
      commands.push([...pkg, "exec", "tsc", "--noEmit"]);
      commands.push([...pkg, "exec", "tsc", "-p", "tsconfig.node.json"]);
    } else if (name === "media-processor") {
      // The host `dist` emitted by `build:container` is only consumed inside the Docker image;
      // hosted checks only need the container compiler settings' type information.
      commands.push(
        [...pkg, "build"],
        [...pkg, "exec", "tsc", "-p", "tsconfig.container.json", "--noEmit"],
      );
    } else commands.push([...pkg, "exec", "tsc", "--noEmit"]);
  }
  return commands;
}

function packageTestCommand(path) {
  const name = packageName(path);
  return ["--filter", `@repo/${name}`, name === "worker" ? "test" : "test:run"];
}

function selectWebTestsSafely(changed) {
  try {
    return selectWebTests({
      changed,
      index: getWebTestIndex(),
      focused: WEB_FOCUSED_TEST_MAP,
      build: WEB_BUILD_TEST_MAP,
      forceFull: process.env.CI_FORCE_FULL_WEB === "1",
    });
  } catch (error) {
    console.warn(`Web test selection failed; running the full suite: ${error.message}`);
    return { mode: "full", tests: [], build: false, reasons: ["selector-error"], rules: new Map() };
  }
}

function reportWebSelection(selection, needsBuild) {
  const counts = {};
  for (const rule of selection.rules.values()) counts[rule] = (counts[rule] ?? 0) + 1;
  const line = `Web test selection: ${selection.mode}; selected ${selection.tests.length} test files; build=${needsBuild}; rules=${JSON.stringify(counts)}; reasons=${selection.reasons.join(" | ") || "-"}`;
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${line}\n`);
}

export function checkCommands(mode, scope, files = [], options = {}) {
  if (!["pr", "full"].includes(mode)) throw new Error(`Unknown check mode: ${mode}`);
  if (scope.docs_only) return [];
  const commands = [["check:pnpm"]];
  if (mode === "full") {
    commands.push(...structuralCommands(files, true));
    commands.push(...rootTestCommands(files));
    if (scope.migrations) commands.push(["--filter", "@repo/api", "db:migrate:test"]);
    return commands;
  }

  const changedBiomeFiles = biomeFiles(files);
  if (files.includes("biome.json") || files.some(isWebLintTool)) {
    const otherFiles = changedBiomeFiles.filter(
      (file) => file !== "biome.json" && !file.startsWith("apps/web/"),
    );
    commands.push(["exec", "biome", "check", "apps/web", "biome.json", ...otherFiles]);
    commands.push(["exec", "node", "--test", "scripts/biome/clipboard.test.mjs"]);
  } else if (changedBiomeFiles.length) {
    commands.push(["exec", "biome", "check", ...changedBiomeFiles]);
  }
  commands.push(...structuralCommands(files));
  commands.push(...rootTestCommands(files));
  if (scope.migrations) commands.push(["--filter", "@repo/api", "db:migrate:test"]);
  commands.push(...typecheckCommands(scope.packages));
  if (
    files.some(
      (file) =>
        API_IMAGE_CONTEXT_EVAL_INPUTS.has(file) || file === "apps/api/tsconfig.agent-eval.json",
    )
  ) {
    commands.push(["--filter", "@repo/api", "agent:eval:typecheck"]);
    // Always filter out paid live cases, even when a caller's environment enables them.
    commands.push([
      "--filter",
      "@repo/api",
      "exec",
      "vitest",
      "run",
      "--config",
      "scripts/agent-image-context-eval.config.ts",
      "--testNamePattern",
      "image context eval boundary",
    ]);
  }

  const apiTests = options.apiTests ?? [];
  const runtimeTests = options.runtimeTests ?? [];
  const globalSuites = files.some(isGlobalDependencyInput);
  if (globalSuites || files.some(isApiUnitInfrastructure))
    commands.push(["--filter", "@repo/api", "exec", "vitest", "run", "--project", "unit"]);
  const hasDatabaseTests =
    globalSuites ||
    files.some(isRuntimeFullSuiteInput) ||
    apiTests.some((test) => test.project === "database") ||
    runtimeTests.some((path) => path.endsWith(".integration.test.ts"));
  if (hasDatabaseTests && !scope.migrations)
    commands.push(["--filter", "@repo/api", "db:push:test"]);
  if (apiTests.length)
    commands.push([
      "--filter",
      "@repo/api",
      "exec",
      "vitest",
      "run",
      ...apiTests.map((test) => test.path),
      "--passWithNoTests",
    ]);

  const { webChanges, needsHostingCheck, needsArtifactCheck } = getWebCheckScope(
    files,
    WEB_BUILD_TEST_MAP,
  );

  for (const path of scope.direct_packages) {
    if (path === "apps/api") continue;
    if (globalSuites) continue;
    if (path === "apps/web") {
      const selection = selectWebTestsSafely(
        webChanges.filter((file) => existsSync(resolve("apps/web", file))),
      );
      reportWebSelection(selection, needsArtifactCheck);
      if (selection.mode === "full") commands.push(["--filter", "@repo/web", "test:run"]);
      else if (selection.tests.length)
        commands.push([
          "--filter",
          "@repo/web",
          "exec",
          "node",
          "--import",
          "tsx",
          "--import=./scripts/css-stub-register.mjs",
          "--test",
          "--test-force-exit",
          ...selection.tests,
        ]);
      continue;
    }
    if (!VITEST_PACKAGES.has(path)) continue;
    if (
      files.includes(`${path}/package.json`) ||
      (path === "apps/generation-runtime" && files.some(isRuntimeFullSuiteInput))
    ) {
      commands.push(packageTestCommand(path));
      continue;
    }
    const related = relativePackageFiles(files.filter(existsSync), path);
    if (related.length)
      commands.push([
        "--filter",
        `@repo/${packageName(path)}`,
        "exec",
        "vitest",
        "related",
        ...related,
        "--run",
        "--passWithNoTests",
      ]);
  }
  if (globalSuites)
    for (const path of VITEST_PACKAGES) {
      if (path === "apps/api") continue;
      commands.push(packageTestCommand(path));
    }
  if (globalSuites) commands.push(["--filter", "@repo/web", "test:run"]);
  if (needsArtifactCheck) {
    commands.push(["--filter", "@repo/web", "build:bundle"]);
    commands.push(["check:domain-artifacts"]);
  }
  if (needsHostingCheck) {
    commands.push(["--filter", "@repo/web", "exec", "node", "scripts/check-hosting.mjs"]);
  }
  return commands;
}

async function main() {
  const [mode = "pr", ...args] = process.argv.slice(2);
  if (!["plan", "pr", "full"].includes(mode)) throw new Error(`Unknown check mode: ${mode}`);
  if (args.length && (args.length !== 2 || args[0] !== "--base" || !args[1]))
    throw new Error("Usage: ci-check.mjs plan|pr|full [--base COMMIT]");
  const defaultBase = mode === "full" ? "origin/production" : "origin/main";
  const base = args[1] ?? process.env.CI_BASE_SHA ?? defaultBase;
  const files = changedFiles(base, !process.env.CI, true);
  const scope = classifyChanges(files);
  const apiTests =
    mode !== "full" && scope.direct_packages.includes("apps/api")
      ? await discoverApiTests(files)
      : [];
  const runtimeTests =
    mode !== "full" && scope.direct_packages.includes("apps/generation-runtime")
      ? await discoverRuntimeTests(files)
      : [];
  console.log(
    `Verification mode: ${mode}; base: ${base}; scope: ${JSON.stringify(scope)}; API tests: ${apiTests.length}; runtime tests: ${runtimeTests.length}`,
  );
  const commands = checkCommands(mode === "plan" ? "pr" : mode, scope, files, {
    apiTests,
    runtimeTests,
  });
  const database = commands.some(
    (args) => args.includes("db:migrate:test") || args.includes("db:push:test"),
  );
  if (mode === "plan") {
    if (process.env.GITHUB_OUTPUT)
      appendFileSync(process.env.GITHUB_OUTPUT, `database=${database}\n`);
    else console.log(`database=${database}`);
    return;
  }
  if (database)
    console.log(
      "Database checks reset berryon_test. Do not run database suites concurrently across worktrees.",
    );
  for (const args of commands) {
    console.log(`> corepack pnpm@12.5.1 ${args.join(" ")}`);
    const env = args.includes("build:bundle")
      ? { ...process.env, NODE_ENV: "production" }
      : process.env;
    const result = spawnSync("corepack", ["pnpm@12.5.1", ...args], { stdio: "inherit", env });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      process.exitCode = result.status ?? 1;
      break;
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
