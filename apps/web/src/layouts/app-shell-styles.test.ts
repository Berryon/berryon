import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("app layout shell avoids backdrop blur classes", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const filesToCheck = [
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

function collectTsFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      return collectTsFiles(fullPath);
    }
    return entry.isFile() && /\.(ts|tsx)$/.test(entry.name) ? [fullPath] : [];
  });
}

test("app-level asset library stays independent from tldraw runtime", () => {
  const appRoot = resolve(import.meta.dirname, "..");
  const filesToCheck = [
    resolve(appRoot, "layouts/app-layout.tsx"),
    ...collectTsFiles(resolve(appRoot, "components/assets")),
  ];

  for (const file of filesToCheck) {
    const source = readFileSync(file, "utf8");
    assert.equal(source.includes('from "tldraw"'), false, `tldraw import found in ${file}`);
    assert.equal(source.includes("from 'tldraw'"), false, `tldraw import found in ${file}`);
  }
});
