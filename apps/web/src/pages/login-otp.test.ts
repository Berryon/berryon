import assert from "node:assert/strict";
import test from "node:test";
import { getOtpSlotValues, isOtpCodeComplete, normalizeOtpCode } from "@/components/auth/otp-code";

test("normalizeOtpCode keeps only the first six digits", () => {
  assert.equal(normalizeOtpCode("12 34-56-78"), "123456");
});

test("isOtpCodeComplete requires exactly six normalized digits", () => {
  assert.equal(isOtpCodeComplete("12345"), false);
  assert.equal(isOtpCodeComplete("123456"), true);
  assert.equal(isOtpCodeComplete("1234567"), true);
});

test("getOtpSlotValues returns stable display slots", () => {
  assert.deepEqual(getOtpSlotValues("12a4"), ["1", "2", "4", "", "", ""]);
});
