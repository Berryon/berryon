import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const footerSource = readFileSync(resolve(import.meta.dirname, "./public-footer.tsx"), "utf8");

test("public footer links to legal pages on the marketing apex", () => {
  assert.match(footerSource, /MARKETING_PRIVACY_URL = "https:\/\/berryon\.art\/privacy"/);
  assert.match(footerSource, /MARKETING_TERMS_URL = "https:\/\/berryon\.art\/terms"/);
  assert.match(footerSource, /href=\{MARKETING_PRIVACY_URL\}/);
  assert.match(footerSource, /href=\{MARKETING_TERMS_URL\}/);
  assert.equal(footerSource.includes('<span className="text-sm text-muted-foreground"'), false);
});
