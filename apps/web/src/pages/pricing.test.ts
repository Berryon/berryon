import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const pricingSource = readFileSync(resolve(import.meta.dirname, "./pricing.tsx"), "utf8");

test("pricing login redirect preserves the selected return page", () => {
  assert.match(pricingSource, /useLocation\(\)/);
  assert.match(pricingSource, /navigate\(ROUTES\.LOGIN, \{ state: \{ from: location \} \}\)/);
});
