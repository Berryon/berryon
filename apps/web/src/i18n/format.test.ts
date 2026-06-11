import assert from "node:assert/strict";
import test from "node:test";
import { formatDateOnly } from "./format";

test("formatDateOnly treats YYYY-MM-DD as a local calendar date", () => {
  assert.equal(formatDateOnly("2026-07-01", "en"), "7/1/2026");
});
