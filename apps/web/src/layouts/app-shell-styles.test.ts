import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
