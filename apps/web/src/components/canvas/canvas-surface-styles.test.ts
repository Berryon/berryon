import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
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

test("canvas floating surfaces keep visible glass backgrounds", () => {
  const canvasDir = resolve(import.meta.dirname, ".");
  const files = collectTsxFiles(canvasDir);
  let usesPopover96 = false;

  for (const file of files) {
    const source = readFileSync(file, "utf8");
    assert.equal(source.includes("bg-popover/90"), false, `legacy weak surface in ${file}`);
    if (source.includes("bg-popover/75")) {
      usesPopover96 = true;
    }
  }

  const floatingToolbar = readFileSync(resolve(canvasDir, "floating-toolbar.tsx"), "utf8");
  const infoPopover = readFileSync(resolve(canvasDir, "toolbar-info-popover.tsx"), "utf8");

  assert.equal(floatingToolbar.includes("backdrop-blur-md"), true);
  assert.equal(infoPopover.includes("backdrop-blur-md"), true);
  assert.equal(usesPopover96, true);
});
