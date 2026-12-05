import assert from "node:assert/strict";
import test from "node:test";
import { formatTaskDuration, getTaskStatusVariant } from "./task-log-format";

test("task log formatting keeps timing and status diagnostics readable", () => {
  assert.equal(formatTaskDuration(null, null), "—");
  assert.equal(formatTaskDuration("2026-08-21T01:00:00.000Z", "2026-08-21T01:00:00.450Z"), "450ms");
  assert.equal(formatTaskDuration("2026-08-21T01:00:00.000Z", "2026-08-21T01:00:02.000Z"), "2.0s");
  assert.equal(getTaskStatusVariant("failed"), "destructive");
});
