import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

function collectTsxFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      return collectTsxFiles(fullPath);
    }
    return entry.isFile() && entry.name.endsWith(".tsx") ? [fullPath] : [];
  });
}

test("canvas components avoid unsupported text-foreground/88 class", () => {
  const canvasDir = resolve(import.meta.dirname, ".");
  const files = collectTsxFiles(canvasDir);
  let hasAlphaForegroundClass = false;

  for (const file of files) {
    const source = readFileSync(file, "utf8");
    assert.equal(
      source.includes("text-foreground/88"),
      false,
      `unsupported class found in ${file}`,
    );
    if (source.includes("text-foreground/90")) {
      hasAlphaForegroundClass = true;
    }
  }

  assert.equal(hasAlphaForegroundClass, true);
});

test("canvas components avoid foreground glow shadow classes", () => {
  const canvasDir = resolve(import.meta.dirname, ".");
  const files = collectTsxFiles(canvasDir);
  const foregroundGlowShadowRegex = /shadow-\[(?!inset_)[^\]]*hsl\(var\(--foreground\)[^\]]*\]/;

  for (const file of files) {
    const source = readFileSync(file, "utf8");
    assert.equal(
      foregroundGlowShadowRegex.test(source),
      false,
      `foreground glow shadow class found in ${file}`,
    );
  }
});
