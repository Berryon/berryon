#!/usr/bin/env npx tsx
/**
 * Guard against unsanitized shape.meta writes to tldraw editor.
 *
 * When calling editor.updateShape() or editor.createShape() with a meta field,
 * the value MUST be wrapped with sanitizeSerializableMeta() or sanitizeMeta().
 *
 * Reason: tldraw validates that all meta values are JSON-serializable.
 * Spreading shape.meta can include undefined fields from older shapes,
 * causing ValidationError crash in production.
 *
 * Safe patterns:
 *   meta: {}                                    // empty object
 *   meta: sanitizeMeta({ ... })                 // wrapped
 *   meta: sanitizeSerializableMeta({ ... })     // wrapped
 *   meta: resolvedMeta                          // variable (assumed sanitized elsewhere)
 *
 * Unsafe patterns:
 *   meta: { ...shape.meta, name }               // spreading without sanitize
 *   meta: { source: "ai-generated", ... }       // object literal without sanitize
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { type Expression, parseSync, Visitor } from "oxc-parser";

const SCAN_ROOT = path.join(process.cwd(), "apps/web/src");
const EXTENSIONS = [".ts", ".tsx"];
const EXCLUDE_DIRS = ["node_modules", "dist", ".git", ".turbo"];

// Files allowed to have unsanitized meta writes.
// These are the sanitization functions themselves or test files.
const WHITELIST = new Set([
  "lib/generation-binding.ts", // sanitizeSerializableMeta implementation
  "lib/image-assets/sanitize.ts", // sanitizeMeta implementation
  "lib/generation-binding.test.ts", // test file
  "lib/placeholder-layout.test.ts", // test file
  "components/canvas/generation-task-sync-utils.test.ts", // test file
  "components/canvas/layers-panel/layer-item-utils.test.ts", // test file
  "components/canvas/layers-panel/layer-item-utils.state.test.ts", // test file
]);

// Function names that sanitize meta
const SANITIZE_FUNCTIONS = new Set([
  "sanitizeMeta",
  "sanitizeSerializableMeta",
  "writeGenerationBinding", // internally calls sanitizeSerializableMeta
]);

interface Violation {
  file: string;
  line: number;
  text: string;
  reason: string;
}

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

function isSafeMetaValue(node: Expression): boolean {
  switch (node.type) {
    case "ParenthesizedExpression":
    case "TSAsExpression":
    case "TSTypeAssertion":
    case "TSSatisfiesExpression":
    case "TSNonNullExpression":
      return isSafeMetaValue(node.expression);
    case "ObjectExpression":
      return node.properties.length === 0;
    case "CallExpression":
      return node.callee.type === "Identifier" && SANITIZE_FUNCTIONS.has(node.callee.name);
    case "Identifier":
      // Variables and property references are sanitized at their definition site.
      return true;
    case "MemberExpression":
      return !node.computed;
    default:
      return false;
  }
}

export function findShapeMetaViolations(sourceText: string, relative: string): Violation[] {
  const parsed = parseSync(relative, sourceText);
  if (parsed.errors.length > 0) {
    throw new SyntaxError(`${relative}: ${parsed.errors.map((error) => error.message).join("; ")}`);
  }
  const violations: Violation[] = [];
  const lines = sourceText.split("\n");
  new Visitor({
    CallExpression(call) {
      if (call.callee.type !== "MemberExpression") return;
      const { property, computed } = call.callee;
      let method: string | undefined;
      if (!computed && property.type === "Identifier") method = property.name;
      if (computed && property.type === "Literal" && typeof property.value === "string") {
        method = property.value;
      }
      if (method !== "updateShape" && method !== "createShape") return;
      const arg = call.arguments[0];
      if (arg?.type !== "ObjectExpression") return;
      for (const prop of arg.properties) {
        if (prop.type !== "Property") continue;
        const key = prop.key;
        const isMeta =
          (!prop.computed && key.type === "Identifier" && key.name === "meta") ||
          (key.type === "Literal" && key.value === "meta");
        if (!isMeta) continue;
        const line = sourceText.slice(0, prop.start).split("\n").length;
        const endLine = sourceText.slice(0, prop.end).split("\n").length;
        if (
          lines
            .slice(line - 1, endLine)
            .join("\n")
            .includes("shape-meta-ok")
        )
          continue;
        if (!isSafeMetaValue(prop.value as Expression)) {
          violations.push({
            file: relative,
            line,
            text: lines[line - 1].trim(),
            reason: "meta value is not wrapped with sanitizeMeta/sanitizeSerializableMeta",
          });
        }
      }
    },
  }).visit(parsed.program);
  return violations;
}

function scan(file: string, relative: string): Violation[] {
  return findShapeMetaViolations(fs.readFileSync(file, "utf8"), relative);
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
    console.log(`✅ check-shape-meta: all ${files.length} files sanitize shape meta correctly`);
    return;
  }

  console.error(`\n❌ ${violations.length} unsanitized shape meta write(s):\n`);
  for (const v of violations) {
    console.error(`  apps/web/src/${v.file}:${v.line}`);
    console.error(`    ${v.text}`);
    console.error(`    → ${v.reason}\n`);
  }
  console.error(
    "Fix: wrap meta value with sanitizeMeta() or sanitizeSerializableMeta() from @/lib/generation-binding.",
  );
  console.error("Exception: meta: {} (empty object) and variable references are allowed.");
  console.error(
    `If intentionally unsafe, add "// shape-meta-ok: <reason>" comment on the same line.`,
  );
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
