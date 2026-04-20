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
import * as ts from "typescript";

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

function isMetaPropertyAssignment(node: ts.Node): node is ts.PropertyAssignment {
  return (
    ts.isPropertyAssignment(node) &&
    ts.isIdentifier(node.name) &&
    node.name.text === "meta"
  );
}

function isShapeMethodCall(node: ts.Node): boolean {
  if (!ts.isCallExpression(node)) return false;
  const expr = node.expression;
  if (!ts.isPropertyAccessExpression(expr)) return false;
  const methodName = expr.name.text;
  return methodName === "updateShape" || methodName === "createShape";
}

function isSanitizeCall(node: ts.Node): boolean {
  if (!ts.isCallExpression(node)) return false;
  const expr = node.expression;
  if (ts.isIdentifier(expr)) {
    return SANITIZE_FUNCTIONS.has(expr.text);
  }
  return false;
}

function isEmptyObjectLiteral(node: ts.Node): boolean {
  return ts.isObjectLiteralExpression(node) && node.properties.length === 0;
}

function isIdentifierOrPropertyAccess(node: ts.Node): boolean {
  // Variables like `resolvedMeta`, `newMeta`, `next.meta` are assumed safe
  // because they should be sanitized at their definition site
  return ts.isIdentifier(node) || ts.isPropertyAccessExpression(node);
}

function isAsExpression(node: ts.Node): boolean {
  // Type assertions like `sanitizeMeta({...}) as ImageMeta`
  return ts.isAsExpression(node);
}

function isSafeMetaValue(node: ts.Node): boolean {
  // Unwrap type assertions
  if (isAsExpression(node)) {
    return isSafeMetaValue((node as ts.AsExpression).expression);
  }

  // Safe: empty object {}
  if (isEmptyObjectLiteral(node)) return true;

  // Safe: sanitize function call
  if (isSanitizeCall(node)) return true;

  // Safe: variable reference (assumed sanitized elsewhere)
  if (isIdentifierOrPropertyAccess(node)) return true;

  return false;
}

function findViolations(sourceFile: ts.SourceFile, relative: string): Violation[] {
  const violations: Violation[] = [];
  const sourceText = sourceFile.getFullText();

  function visit(node: ts.Node) {
    // Look for editor.updateShape({ ... }) or editor.createShape({ ... })
    if (isShapeMethodCall(node)) {
      const call = node as ts.CallExpression;
      if (call.arguments.length > 0) {
        const arg = call.arguments[0];
        if (ts.isObjectLiteralExpression(arg)) {
          // Find meta property
          for (const prop of arg.properties) {
            if (isMetaPropertyAssignment(prop)) {
              const metaValue = (prop as ts.PropertyAssignment).initializer;

              // Check if line has opt-out comment
              const lineStart = sourceFile.getLineAndCharacterOfPosition(prop.getStart());
              const lineEnd = sourceFile.getLineAndCharacterOfPosition(prop.getEnd());
              const lineText = sourceText
                .split("\n")
                .slice(lineStart.line, lineEnd.line + 1)
                .join("\n");
              if (lineText.includes("shape-meta-ok")) continue;

              if (!isSafeMetaValue(metaValue)) {
                const { line } = sourceFile.getLineAndCharacterOfPosition(prop.getStart());
                const lineContent = sourceText.split("\n")[line];
                violations.push({
                  file: relative,
                  line: line + 1,
                  text: lineContent.trim(),
                  reason: "meta value is not wrapped with sanitizeMeta/sanitizeSerializableMeta",
                });
              }
            }
          }
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return violations;
}

function scan(file: string, relative: string): Violation[] {
  const sourceText = fs.readFileSync(file, "utf-8");
  const sourceFile = ts.createSourceFile(file, sourceText, ts.ScriptTarget.Latest, true);
  return findViolations(sourceFile, relative);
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
    `Fix: wrap meta value with sanitizeMeta() or sanitizeSerializableMeta() from @/lib/generation-binding.`,
  );
  console.error(`Exception: meta: {} (empty object) and variable references are allowed.`);
  console.error(
    `If intentionally unsafe, add "// shape-meta-ok: <reason>" comment on the same line.`,
  );
  process.exit(1);
}

main();
