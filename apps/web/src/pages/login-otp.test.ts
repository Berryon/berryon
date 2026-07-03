import assert from "node:assert/strict";
import test from "node:test";
import { isOtpCodeComplete, normalizeOtpCode } from "./login-otp";

test("normalizeOtpCode keeps only the first six digits", () => {
  assert.equal(normalizeOtpCode("12 34-56-78"), "123456");
});

test("isOtpCodeComplete requires exactly six normalized digits", () => {
  assert.equal(isOtpCodeComplete("12345"), false);
  assert.equal(isOtpCodeComplete("123456"), true);
  assert.equal(isOtpCodeComplete("1234567"), true);
});
