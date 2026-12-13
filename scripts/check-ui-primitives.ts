/**
 * Repo-level guard for the shared UI primitives contract.
 *
 * Covers both marketing/component directories and open-source top-level public route modules
 * (`oss-releases.tsx`, plus `pricing.tsx`, `compare-pricing.tsx` and `enterprise.tsx` in Cloud)
 * as well as `apps/web/src/pages/public` when present. Runs from `scripts/ci.mjs` for every
 * Web change and from `pnpm quality`.
 *
 * Rules:
 * - `MarketingSelect` and `scripts/check-ui-primitives.test.ts` must exist.
 * - Workspace overlays use shared primitives to retain portal layering and focus.
 * - Public/marketing surfaces must not use a raw `<select>`.
 * - The shared `SelectTrigger` must keep the 16px caret inset (`pl-3 pr-4`) and `shrink-0`.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync, Visitor } from "oxc-parser";

const SHARED_SELECT = "apps/web/src/components/ui/marketing-select.tsx";
const GUARD_TEST = "scripts/check-ui-primitives.test.ts";
const PRIMITIVE = "apps/web/src/components/ui/select.tsx";
const CONTAINER_OVERLAY_PRIMITIVES = new Set([
  "DialogContent",
  "AlertDialogContent",
  "SheetContent",
  "PopoverContent",
]);
const TAILWIND_Z_INDEX_CLASS = /(?<![\w-])z-(?:\[\d+\]|\d+)(?![\w-])/;
const SURFACE_DIRS = [
  "apps/web/marketing/components",
  "apps/web/src/site/components",
  "apps/web/src/components/public",
  "apps/web/src/pages/public",
];
const PUBLIC_PAGE_FILES = [
  "apps/web/src/pages/oss-releases.tsx",
  "apps/web/src/pages/pricing.tsx",
  "apps/web/src/pages/compare-pricing.tsx",
  "apps/web/src/pages/enterprise.tsx",
];

function collectTsx(root: string, directory: string): string[] {
  const full = join(root, directory);
  if (!existsSync(full)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    const child = join(full, entry.name);
    if (entry.isDirectory()) files.push(...collectTsx(root, relative(root, child)));
    else if (entry.isFile() && entry.name.endsWith(".tsx") && !entry.name.includes(".test."))
      files.push(child);
  }
  return files;
}

export function checkUiPrimitives(root: string): string[] {
  const errors: string[] = [];
  const requireFile = (relPath: string): string | null => {
    const full = join(root, relPath);
    if (!existsSync(full)) {
      errors.push(`missing required file: ${relPath}`);
      return null;
    }
    return readFileSync(full, "utf8");
  };

  const marketingSelect = requireFile(SHARED_SELECT);
  if (marketingSelect) {
    for (const token of ["h-11", "rounded-xl", "px-4"]) {
      if (!marketingSelect.includes(token)) {
        errors.push(`${SHARED_SELECT} must keep ${token} in the public trigger token set`);
      }
    }
  }

  requireFile(GUARD_TEST);

  const primitiveSource = requireFile(PRIMITIVE);
  if (primitiveSource) {
    if (!primitiveSource.includes("pl-3 pr-4")) {
      errors.push(`${PRIMITIVE} must reserve a 16px caret inset (pl-3 pr-4)`);
    }
    if (!primitiveSource.includes("shrink-0")) {
      errors.push(`${PRIMITIVE} caret icon must not shrink (shrink-0)`);
    }
  }

  const tsxFiles = new Set<string>();
  for (const surface of SURFACE_DIRS) {
    for (const file of collectTsx(root, surface)) tsxFiles.add(file);
  }
  for (const relPath of PUBLIC_PAGE_FILES) {
    const full = join(root, relPath);
    if (existsSync(full)) tsxFiles.add(full);
  }

  for (const file of [...tsxFiles].sort()) {
    if (/<select\b/.test(readFileSync(file, "utf8"))) {
      errors.push(
        `raw <select> on a public surface: ${relative(root, file)} — use MarketingSelect`,
      );
    }
  }

  // Flow owns a separate overlay stack. Guard workspace features that use our shared UI.
  const overlayDirs = [
    "apps/web/src/components",
    "apps/web/src/pages",
    "apps/web/marketing/components",
  ];
  for (const directory of overlayDirs) {
    for (const file of collectTsx(root, directory)) {
      const path = relative(root, file).replaceAll("\\", "/");
      if (/^apps\/web\/src\/components\/(?:ui|node-flow)\//.test(path)) continue;
      const source = readFileSync(file, "utf8");
      if (
        directory !== "apps/web/marketing/components" &&
        /\bfrom\s*["']@radix-ui\/react-(?:alert-dialog|dialog|dropdown-menu|popover|select|tooltip)["']/.test(
          source,
        )
      ) {
        errors.push(
          `direct Radix overlay import in ${path} — use @/components/ui so nested portals inherit their layer`,
        );
      }
      if (!/DialogContent|AlertDialogContent|SheetContent|PopoverContent/.test(source)) continue;
      const parsed = parseSync(file, source);
      if (parsed.errors.length) {
        errors.push(`failed to parse ${path}: ${parsed.errors[0].message}`);
        continue;
      }
      new Visitor({
        JSXOpeningElement(node) {
          if (
            node.name.type !== "JSXIdentifier" ||
            !CONTAINER_OVERLAY_PRIMITIVES.has(node.name.name)
          ) {
            return;
          }
          const match = source.slice(node.start, node.end).match(TAILWIND_Z_INDEX_CLASS);
          if (!match) return;
          const line = source.slice(0, node.start).split("\n").length;
          errors.push(
            `Tailwind z-index class "${match[0]}" on <${node.name.name}> in ${path}:${line} — pass numeric style={{ zIndex }} so nested portals inherit the layer`,
          );
        },
      }).visit(parsed.program);
    }
  }
  return errors;
}

function main(): number {
  const repoRoot = resolve(import.meta.dirname, "..");
  const errors = checkUiPrimitives(repoRoot);
  if (errors.length > 0) {
    console.error("check-ui-primitives: FAILED");
    for (const error of errors) console.error(`  - ${error}`);
    return 1;
  }
  console.log("✅ check-ui-primitives: shared select and portal contracts intact");
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
