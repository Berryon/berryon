#!/usr/bin/env npx tsx
/**
 * Guard against raw <img> and `new Image()` for CDN-facing code.
 *
 * Any image whose src may resolve to our R2 CDN must go through
 *   <CdnImage>  (components/common/cdn-image.tsx)
 *   loadCdnImage() (lib/cdn-image.ts)
 * so that crossOrigin="anonymous" is always set. Otherwise the Cloudflare
 * edge cache can get polluted with no-ACAO responses and canvas.drawImage
 * will taint the canvas.
 *
 * Files in WHITELIST are allowed to keep raw usage (local assets, blob URLs,
 * or the CdnImage implementation itself).
 */
import fs from "node:fs";
import path from "node:path";

const SCAN_ROOT = path.join(process.cwd(), "apps/web/src");
const EXTENSIONS = [".ts", ".tsx"];
const EXCLUDE_DIRS = ["node_modules", "dist", ".git", ".turbo"];

// Files allowed to use raw <img> or new Image().
// Reasons documented next to each entry.
const WHITELIST = new Set([
  "components/common/cdn-image.tsx", // the component itself
  "lib/cdn-image.ts", // the helper itself
  "lib/image-assets.ts", // already sets crossOrigin="anonymous"
  "components/common/logo.tsx", // local /assets/logo.png
  "components/landing/hero.tsx", // local landing asset
  "components/landing/showcase-section.tsx", // local landing asset
  "pages/landing-page.tsx", // local landing asset
  "components/canvas/canvas-context-menu.tsx", // blob: URL from fetch()
  "stores/upload-slice.ts", // blob: URL from File
  "components/canvas/video-shape-component.tsx", // poster is data: URL; video element already sets crossOrigin
  "components/common/markdown.tsx", // renders user-provided markdown; sets crossOrigin="anonymous" on every img
]);

const IMG_PATTERN = /<img[\s>]/;
const NEW_IMAGE_PATTERN = /\bnew Image\s*\(/;

function walk(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!EXCLUDE_DIRS.includes(entry.name)) files.push(...walk(full));
    } else if (EXTENSIONS.includes(path.extname(entry.name))) {
      files.push(full);
    }
  }
  return files;
}

interface Violation {
  file: string;
  line: number;
  text: string;
  kind: "img" | "new Image";
}

function scan(file: string, relative: string): Violation[] {
  const text = fs.readFileSync(file, "utf-8");
  const violations: Violation[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Skip single-line comments and lines with explicit opt-out
    if (line.includes("cdn-image-ok")) continue;
    if (IMG_PATTERN.test(line)) {
      violations.push({ file: relative, line: i + 1, text: line.trim(), kind: "img" });
    }
    if (NEW_IMAGE_PATTERN.test(line)) {
      violations.push({ file: relative, line: i + 1, text: line.trim(), kind: "new Image" });
    }
  }
  return violations;
}

function main() {
  if (!fs.existsSync(SCAN_ROOT)) {
    console.error(`Scan root not found: ${SCAN_ROOT}`);
    process.exit(1);
  }

  const files = walk(SCAN_ROOT);
  const violations: Violation[] = [];
  for (const full of files) {
    const relative = path.relative(SCAN_ROOT, full);
    if (WHITELIST.has(relative)) continue;
    violations.push(...scan(full, relative));
  }

  if (violations.length === 0) {
    console.log(`✅ check-cdn-image: all ${files.length} files use <CdnImage> / loadCdnImage()`);
    return;
  }

  console.error(
    `\n❌ ${violations.length} raw <img>/new Image() usage(s) outside the whitelist:\n`,
  );
  for (const v of violations) {
    console.error(`  apps/web/src/${v.file}:${v.line}  [${v.kind}]`);
    console.error(`    ${v.text}`);
  }
  console.error(
    `\nFix: replace with <CdnImage> (from @/components/common/cdn-image) or loadCdnImage() (from @/lib/cdn-image).`,
  );
  console.error(
    `If the src is guaranteed local/blob/data, add the file to WHITELIST in scripts/check-cdn-image.ts`,
  );
  console.error(`or append the comment "// cdn-image-ok: <reason>" on the same line to opt out.`);
  process.exit(1);
}

main();
