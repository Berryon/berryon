import { strict as assert } from "node:assert";
import { test } from "node:test";
import { isValidProfileWebsiteInput } from "./account-profile-validation";

test("isValidProfileWebsiteInput accepts http and https profile websites", () => {
  assert.equal(isValidProfileWebsiteInput("https://example.com"), true);
  assert.equal(isValidProfileWebsiteInput(" http://example.com/profile "), true);
});

test("isValidProfileWebsiteInput rejects non-web profile websites", () => {
  assert.equal(isValidProfileWebsiteInput("javascript:alert(1)"), false);
  assert.equal(isValidProfileWebsiteInput("mailto:hello@example.com"), false);
});
