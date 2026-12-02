import assert from "node:assert/strict";
import test from "node:test";
import { parseOAuthErrorCode } from "./oauth-error";

test("maps known OAuth callback errors and ignores empty values", () => {
  assert.equal(parseOAuthErrorCode(null), null);
  assert.equal(parseOAuthErrorCode(""), null);
  assert.equal(parseOAuthErrorCode("   "), null);
  assert.equal(parseOAuthErrorCode("access_denied"), "cancelled");
  assert.equal(parseOAuthErrorCode("DISCORD_EMAIL_UNVERIFIED"), "discord_email_unverified");
  assert.equal(parseOAuthErrorCode("EMAIL_DOMAIN_NOT_ALLOWED"), "email_domain_not_allowed");
  assert.equal(parseOAuthErrorCode("account_not_linked"), "account_not_linked");
  assert.equal(parseOAuthErrorCode("unable_to_create_user"), "generic");
});
