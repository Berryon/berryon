import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./api.ts"), "utf8");

test("generation-limit copy loads its lazy namespace before showing a public-page error", () => {
  assert.match(
    source,
    /if \(isActiveGenerationLimitError\(errorCode\)\) \{\s+await i18n\.loadNamespaces\("canvas"\);/,
  );
});
