import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const footerSource = readFileSync(resolve(import.meta.dirname, "./public-footer.tsx"), "utf8");

test("public footer links to legal pages", () => {
  assert.match(footerSource, /to=\{ROUTES\.PRIVACY\}/);
  assert.match(footerSource, /to=\{ROUTES\.TERMS\}/);
  assert.equal(footerSource.includes('<span className="text-sm text-muted-foreground"'), false);
});
