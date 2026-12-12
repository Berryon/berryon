import { expect, it } from "vitest";
import {
  healthFlagSchema,
  healthOverviewSchema,
  healthReviewSchema,
  healthUpdateSchema,
} from "./agent-health";

it("bounds monitor queries and permits only explicit administrator actions", () => {
  const runId = "12345678-1234-4321-8123-123456789abc",
    issueId = "12345678-1234-4321-8123-123456789def";
  for (const patch of [
    { days: 365 },
    { page: 0 },
    { bucket: 30 },
    { search: "x".repeat(121) },
    { signal: "other" },
  ]) {
    expect(healthOverviewSchema.safeParse({ page: 1, days: 7, ...patch }).success).toBe(false);
  }
  expect(healthFlagSchema.safeParse({ runId, signal: "slow" }).success).toBe(false);
  expect(
    healthReviewSchema.safeParse({ runId, issueId, revision: 1, verdict: "candidate" }).success,
  ).toBe(false);
  const update = {
    issueId,
    revision: 1,
    status: "pending",
    pr: 1,
    fixVersion: "abcdef0",
    deployedAt: new Date().toISOString(),
  };
  expect(healthUpdateSchema.parse(update)).toEqual(update);
  for (const patch of [
    { revision: 0 },
    { pr: -1 },
    { fixVersion: "main" },
    { deployedAt: "yesterday" },
  ]) {
    expect(healthUpdateSchema.safeParse({ ...update, ...patch }).success).toBe(false);
  }
});
