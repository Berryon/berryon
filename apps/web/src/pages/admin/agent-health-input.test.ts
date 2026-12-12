import assert from "node:assert/strict";
import test from "node:test";
import { healthOverviewSchema, healthSignalSchema, healthStatusSchema } from "@repo/shared";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { admin as english } from "@/locales/en/admin";
import { admin as chinese } from "@/locales/zh-CN/admin";
import {
  canLinkHealthPass,
  filterHealthRuns,
  healthIssueCode,
  healthRelease,
  localReleaseTime,
} from "./agent-health-input";

test("filter and page changes preserve the server window and bucket zero", () => {
  const end = "2026-07-07T01:00:00.000Z";
  const first = filterHealthRuns({ days: 7, page: 3 }, end, { bucket: 0 });
  assert.deepEqual(first, { days: 7, page: 1, to: end, bucket: 0 });
  const filtered = filterHealthRuns(first, undefined, { signal: "slow", search: "request" });
  const next = filterHealthRuns(filtered, "2026-07-08T00:00:00.000Z", { page: 2 });
  assert.deepEqual(healthOverviewSchema.parse(next), {
    days: 7,
    page: 2,
    to: end,
    bucket: 0,
    signal: "slow",
    search: "request",
  });
  assert.equal(filterHealthRuns(next, end, { bucket: undefined }).bucket, undefined);
});

test("verification requires evidence for the saved deployment, including its exact timestamp", () => {
  const deployedAt = "2026-07-07T01:30:00.431Z";
  const now = Date.parse(deployedAt) + 60000;
  const issue = { fixVersion: "ab123cd", deployedAt, passed: 1 };
  const time = localReleaseTime(deployedAt);
  const release = healthRelease(issue, "AB123CD", time, now);
  assert.deepEqual(release, { fixVersion: issue.fixVersion, deployedAt, canVerify: true });
  assert.equal(healthRelease(issue, "", "", now)?.canVerify, false);
  assert.equal(
    healthRelease({ ...issue, passed: 0 }, issue.fixVersion, time, now)?.canVerify,
    false,
  );
  assert.equal(healthRelease(issue, "1111111", time, now)?.canVerify, false);
  assert.equal(
    healthRelease(issue, issue.fixVersion, localReleaseTime(new Date(now).toISOString()), now)
      ?.canVerify,
    false,
  );
  assert.equal(healthRelease(issue, issue.fixVersion, time, now - 60001), null);
  assert.equal(healthRelease(issue, "", time, now), null);
  assert.equal(healthRelease(issue, "unknown", time, now), null);
  assert.equal(healthRelease(issue, issue.fixVersion, "", now), null);
});

test("health reads and invalidations are scoped to the admin identity", () => {
  const root = adminQueryKeys.agentHealthRoot("a");
  assert.notDeepEqual(root, adminQueryKeys.agentHealthRoot("b"));
  for (const key of [
    adminQueryKeys.agentHealthOverview("a", { page: 1, days: 7 }),
    adminQueryKeys.agentHealthIssue("a", { issueId: "id", page: 1 }),
  ]) {
    assert.deepEqual(key.slice(0, root.length), root);
  }
});

test("signal and status controls cover every server value in both languages", () => {
  for (const admin of [english, chinese]) {
    assert.deepEqual(
      Object.keys(admin.agentHealth.signals).sort(),
      [...healthSignalSchema.options].sort(),
    );
    assert.deepEqual(
      Object.keys(admin.agentHealth.states).sort(),
      [...healthStatusSchema.options].sort(),
    );
  }
  assert.deepEqual(
    Object.keys(english.agentHealth).sort(),
    Object.keys(chinese.agentHealth).sort(),
  );
});

test("issue labels expose only the tool and diagnostic code when present", () => {
  assert.equal(healthIssueCode("failure:run:none:none"), "");
  assert.equal(healthIssueCode("slow:model:none:SLOW_TTFC"), "SLOW_TTFC");
  assert.equal(healthIssueCode("generation:task:generate_image:none"), "generate_image");
  assert.equal(
    healthIssueCode("tool:tool:read_canvas:MODEL_CANVAS_READ_EMPTY"),
    "read_canvas · MODEL_CANVAS_READ_EMPTY",
  );
});

test("link a pass only for the inspected run, current issue revision and matching release", () => {
  const issue = {
    id: "issue",
    revision: 1,
    fixVersion: "ab123cd",
    deployedAt: "2026-07-07T01:00:00.000Z",
  };
  const run = {
    id: "run",
    version: issue.fixVersion,
    createdAt: issue.deployedAt,
    status: "completed" as const,
  };
  const review = {
    issueId: issue.id,
    revision: issue.revision,
    runId: run.id,
    verdict: "passed" as const,
  };
  assert.equal(canLinkHealthPass(review, issue, run.id, run), true);
  assert.equal(canLinkHealthPass(review, issue, "changed", run), false);
  assert.equal(canLinkHealthPass(review, issue, run.id, { ...run, id: "other" }), false);
  assert.equal(canLinkHealthPass(review, { ...issue, id: "other" }, run.id, run), false);
  assert.equal(canLinkHealthPass(review, { ...issue, revision: 2 }, run.id, run), false);
  assert.equal(canLinkHealthPass(review, issue, run.id, { ...run, version: null }), false);
  assert.equal(canLinkHealthPass(review, issue, run.id, { ...run, version: "ab123cd1" }), false);
  assert.equal(canLinkHealthPass(review, issue, run.id, { ...run, status: "failed" }), false);
  assert.equal(
    canLinkHealthPass(review, issue, run.id, { ...run, createdAt: "2026-07-07T00:59:59.999Z" }),
    false,
  );
});
