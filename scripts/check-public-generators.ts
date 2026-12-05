import fs from "node:fs";
import path from "node:path";
import {
  IMAGE_MODEL_REGISTRY,
  isImageGenerationMarketingToolSlug,
  isSupportedMarketingToolSlug,
} from "@repo/shared";
import { modelPages } from "../apps/web/marketing/data/models";
import { toolPages } from "../apps/web/marketing/data/tools";

const PUBLIC_PAGES_DIR = "apps/web/src/pages/public";
const PUBLIC_GENERATOR_DIRS = [
  "apps/web/marketing/components/marketing",
  "apps/web/src/components/public",
];

/**
 * The ONLY public components permitted to submit or poll marketing-tool generation tasks.
 * New model pages must reuse <PublicModelGenerator kind="image" | "video" /> (or extend its
 * pure-UI parameter sub-controls) instead of forking a bespoke generator component.
 */
const ALLOWED_PUBLIC_GENERATORS = new Set([
  "apps/web/marketing/components/marketing/FixedImageOperationTool.tsx",
  "apps/web/marketing/components/marketing/MarketingToolRunner.tsx",
  "apps/web/marketing/components/marketing/MarketingVideoGenerator.tsx",
  "apps/web/src/components/public/layerize-interactive-tool.tsx",
  "apps/web/src/components/public/model-generator.tsx",
]);

function listTsxFiles(root: string, relativeDir: string): string[] {
  const fullDir = path.join(root, relativeDir);
  if (!fs.existsSync(fullDir)) return [];
  return fs
    .readdirSync(fullDir)
    .filter((name) => name.endsWith(".tsx") && !name.includes(".test."))
    .sort()
    .map((name) => path.join(relativeDir, name));
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

/**
 * Ensures every public model/tool page slug submitted by apps/web is accepted by the
 * shared marketing-tool allowlist used by apps/api.
 */
export function checkMarketingToolSlugContracts(root = process.cwd()): void {
  const errors: string[] = [];

  for (const page of modelPages) {
    if (page.modelId in IMAGE_MODEL_REGISTRY && !isImageGenerationMarketingToolSlug(page.slug)) {
      errors.push(
        `apps/web/marketing/data/models.ts: image model page "${page.slug}" (modelId: "${page.modelId}") is missing from IMAGE_GENERATION_MARKETING_TOOL_SLUGS in packages/shared/src/schemas/marketing-tool-slugs.ts.`,
      );
    }
  }

  for (const page of toolPages) {
    if (!isSupportedMarketingToolSlug(page.slug)) {
      errors.push(
        `apps/web/marketing/data/tools.ts: tool page "${page.slug}" is missing from packages/shared/src/schemas/marketing-tool-slugs.ts.`,
      );
    }
  }

  for (const relativeFile of listTsxFiles(root, PUBLIC_PAGES_DIR)) {
    const source = stripComments(fs.readFileSync(path.join(root, relativeFile), "utf8"));

    for (const match of source.matchAll(/<MarketingToolPage\b[^>]*\btoolSlug="([^"]+)"/g)) {
      const slug = match[1];
      if (!isSupportedMarketingToolSlug(slug)) {
        errors.push(
          `${relativeFile}: <MarketingToolPage toolSlug="${slug}"> is not registered in packages/shared/src/schemas/marketing-tool-slugs.ts.`,
        );
      }
    }

    for (const match of source.matchAll(
      /<(PublicModelGenerator|ModelGenerator|MarketingStyleTryout)\b([\s\S]*?)\/>/g,
    )) {
      const componentName = match[1];
      const propsBlock = match[2];
      if (componentName === "PublicModelGenerator" && /\bkind="video"/.test(propsBlock)) {
        continue;
      }
      if (
        (componentName === "ModelGenerator" || componentName === "PublicModelGenerator") &&
        /\bmodelIds=/.test(propsBlock)
      ) {
        // Multi-model instances intentionally submit "model-generator".
        continue;
      }
      const slugMatch = propsBlock.match(/\bpage=\{\{[\s\S]*?\bslug:\s*"([^"]+)"/);
      if (slugMatch && !isImageGenerationMarketingToolSlug(slugMatch[1])) {
        errors.push(
          `${relativeFile}: <${componentName}> submits page.slug "${slugMatch[1]}", which is missing from IMAGE_GENERATION_MARKETING_TOOL_SLUGS in packages/shared/src/schemas/marketing-tool-slugs.ts.`,
        );
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`Public marketing tool slug contract failed:\n- ${errors.join("\n- ")}`);
  }
}

/**
 * Ensures:
 * 1. No bespoke public model generator component is forked outside the unified PublicModelGenerator stack.
 * 2. Both image and video model generators render through PublicModelGeneratorShell.
 * 3. Every permitted async public generator locks submission while in flight AND while queued/running.
 */
export function checkPublicGeneratorLockContracts(root = process.cwd()): void {
  const errors: string[] = [];

  for (const shellConsumer of [
    "apps/web/src/components/public/model-generator-frame.tsx",
    "apps/web/marketing/components/marketing/MarketingVideoGenerator.tsx",
  ]) {
    const source = stripComments(fs.readFileSync(path.join(root, shellConsumer), "utf8"));
    if (!/\bPublicModelGeneratorShell\b/.test(source)) {
      errors.push(
        `${shellConsumer}: must render through PublicModelGeneratorShell so image and video model pages share one unified workbench shell.`,
      );
    }
  }

  for (const dir of PUBLIC_GENERATOR_DIRS) {
    for (const relativeFile of listTsxFiles(root, dir)) {
      const source = stripComments(fs.readFileSync(path.join(root, relativeFile), "utf8"));
      const usesAsyncTaskPolling = /\bpollTask\s*\(/.test(source);
      const callsMarketingSubmit =
        /api\.api\["marketing-tools"\]/.test(source) ||
        /\brunMarketingToolOperation\s*\(/.test(source) ||
        /\bdecomposeMarketingToolImage\s*\(/.test(source) ||
        /\bgenerateMarketingToolImage\s*\(/.test(source) ||
        /\bsubmitPrivateAvatarVideo\s*\(/.test(source);

      if (!usesAsyncTaskPolling && !callsMarketingSubmit) continue;

      if (!ALLOWED_PUBLIC_GENERATORS.has(relativeFile)) {
        errors.push(
          `${relativeFile}: bespoke public generator detected. Do not fork a new generator component; reuse <PublicModelGenerator kind="image" | "video" /> (or extend its pure-UI parameter controls).`,
        );
        continue;
      }

      const usesSharedTaskHook = /\buseMarketingGenerationTask\s*\(/.test(source);
      const hasActiveTaskLock =
        usesSharedTaskHook ||
        /\bACTIVE_TASK_STATUSES\b/.test(source) ||
        (/["']queued["']/.test(source) && /["']running["']/.test(source));
      const hasSyncSubmitLock = usesSharedTaskHook || /\bsubmittingRef\b/.test(source);

      if (!hasActiveTaskLock) {
        errors.push(
          `${relativeFile}: submits async marketing-tool tasks without locking while the task is queued/running. Use useMarketingGenerationTask or ACTIVE_TASK_STATUSES.`,
        );
      }
      if (!hasSyncSubmitLock) {
        errors.push(
          `${relativeFile}: submits marketing-tool tasks without a synchronous re-entrancy guard (useMarketingGenerationTask or submittingRef).`,
        );
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`Public generator contract failed:\n- ${errors.join("\n- ")}`);
  }
}

export function checkPublicGeneratorContracts(root = process.cwd()): void {
  checkMarketingToolSlugContracts(root);
  checkPublicGeneratorLockContracts(root);
}
