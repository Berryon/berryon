import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import test from "node:test";

const appRoot = resolve(import.meta.dirname, "../../..");
const sharedSelectPath = join(appRoot, "src/components/ui/marketing-select.tsx");
const surfaces = [
  join(appRoot, "marketing/components"),
  join(appRoot, "src/components/public"),
  join(appRoot, "src/pages/public"),
];

function collectTsx(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsx(fullPath));
      continue;
    }
    if (entry.isFile() && entry.name.endsWith(".tsx") && !entry.name.includes(".test.")) {
      files.push(fullPath);
    }
  }
  return files;
}

test("public and marketing surfaces only use the shared select control", () => {
  const offenders = surfaces
    .flatMap(collectTsx)
    .filter((file) => file !== sharedSelectPath)
    .filter((file) => /<select\b/.test(readFileSync(file, "utf8")))
    .map((file) => relative(appRoot, file))
    .sort();

  // A raw <select> falls back to browser-native chrome, which put the caret flush
  // against the border; route every public select through MarketingSelect instead.
  assert.deepEqual(offenders, []);
});

test("shared select keeps the caret inset while the trigger matches public tokens", () => {
  const sharedSelect = readFileSync(sharedSelectPath, "utf8");
  assert.match(sharedSelect, /h-11/);
  assert.match(sharedSelect, /rounded-xl/);
  assert.match(sharedSelect, /px-4/);

  const primitive = readFileSync(join(appRoot, "src/components/ui/select.tsx"), "utf8");
  // The trigger reserves a 16px inset for its caret so the icon never hugs the border.
  assert.match(primitive, /pl-3 pr-4/);
  assert.match(primitive, /shrink-0 opacity-50/);
});
