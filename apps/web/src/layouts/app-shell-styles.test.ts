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

test("app shell avoids backdrop blur classes", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const filesToCheck = [
    ...collectTsxFiles(resolve(appRoot, "components/canvas")),
    resolve(appRoot, "components/layout/app-header.tsx"),
    resolve(appRoot, "components/layout/app-sidebar.tsx"),
    resolve(appRoot, "components/ui/dropdown-menu.tsx"),
  ];

  for (const file of filesToCheck) {
    const source = readFileSync(file, "utf8");
    assert.equal(
      /backdrop-blur(?:-[a-z0-9]+)?/.test(source),
      false,
      `backdrop blur class found in ${file}`,
    );
  }
});
