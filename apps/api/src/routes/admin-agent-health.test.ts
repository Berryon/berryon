import type { HealthIssueDetail, HealthOverview } from "@repo/shared";
import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { agentIssueHistory, agentIssueOccurrences, agentRuns, generationTasks } from "../db/schema";
import {
  seedAgentEvent,
  seedAgentMessage,
  seedAgentRun,
  seedAgentStep,
  seedConversationOwner,
} from "./admin-agent-conversations.test-helpers";
import route from "./admin-agent-health";

const session = vi.hoisted(() => ({ email: null as string | null }));
vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: async () =>
    session.email ? { user: { id: "health-admin", email: session.email } } : null,
}));
const app = new Hono().route("/health", route);
const sha = "abcde12".padEnd(40, "f");
const ago = (minutes: number) => new Date(Date.now() - 60000 * minutes);
function post(path: string, body: unknown) {
  return app.request(`/health/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
async function data<T>(path: string, body: unknown): Promise<T> {
  const res = await post(path, body);
  expect(res.status).toBe(200);
  return ((await res.json()) as { data: T }).data;
}
const overview = (filters = {}) =>
  data<HealthOverview>("overview", { days: 7, page: 1, ...filters });
const issue = (issueId: string) => data<HealthIssueDetail>("issue", { issueId, page: 1 });
async function setup() {
  const { owner, project } = await seedConversationOwner({
    name: "Test",
    email: "hidden@example.com",
    projectName: "Test campaign",
  });
  return { projectId: project.id, userId: owner.id };
}
beforeEach(() => {
  vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  session.email = "admin@example.com";
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Admin Agent monitoring", () => {
  it("protects every read and mutation before validating or scanning", async () => {
    for (const path of ["overview", "issue", "review", "flag", "update"]) {
      session.email = null;
      expect((await post(path, {})).status).toBe(401);
      session.email = "user@example.com";
      expect((await post(path, {})).status).toBe(403);
    }
    expect(await db.execute(sql`SELECT * FROM agent_health_cursor`)).toHaveLength(0);
  });
  it("counts runs once, redacts preview and search, preserves dispositions across overlapping scans", async () => {
    const scope = await setup();
    const message = await seedAgentMessage({
      ...scope,
      role: "user",
      content: [
        {
          type: "text",
          content: "poster 90% hidden@example.com https://example.com?token=secret-code",
        },
      ],
    });
    const run = await seedAgentRun({
      ...scope,
      status: "failed",
      userMessageId: message.id,
      createdAt: ago(10),
    });
    await seedAgentStep({
      runId: run.id,
      turnIndex: 0,
      responseContent: { anomalies: ["SLOW_TTFC"], timing: { firstChunkMs: 9312 } },
    });
    await seedAgentRun({ ...scope, status: "completed", createdAt: ago(30) });
    await seedAgentRun({ ...scope, status: "cancelled", createdAt: ago(1500) });
    const result = await overview({ days: 1 });
    expect(result).toMatchObject({ total: 2, flagged: 1, users: 1, matches: 1 });
    expect(result.buckets).toHaveLength(12);
    expect(result.buckets[11]).toMatchObject({ total: 2, flagged: 1 });
    expect(result.issues).toHaveLength(3);
    expect(result.runs[0].hits).toHaveLength(2);
    expect(result.runs[0].hits).toContainEqual(
      expect.objectContaining({ signal: "slow", firstChunkMs: 9312 }),
    );
    expect(JSON.stringify(result)).not.toMatch(/hidden@|secret-code|https:|health-admin/);
    expect((await overview({ search: "secret-code" })).matches).toBe(0);
    expect((await overview({ search: "90%" })).matches).toBe(1);
    expect(await overview({ bucket: 0 })).toMatchObject({ matches: 0, total: 3, flagged: 2 });
    const slow = result.issues.find((i) => i.signal === "slow")!;
    const review = {
      issueId: slow.id,
      runId: run.id,
      revision: slow.revision,
      verdict: "excluded",
    };
    const writes = await Promise.all([post("review", review), post("review", review)]);
    expect(writes.map((r) => r.status).sort()).toEqual([200, 409]);
    await db.execute(sql`UPDATE agent_health_cursor SET scanned_at=now()-interval '1 minute'`);
    expect(await overview({ signal: "slow" })).toMatchObject({ matches: 0, flagged: 2 });
    expect(await db.select().from(agentIssueOccurrences)).toHaveLength(3);
    expect((await issue(slow.id)).samples).toHaveLength(0);
    expect((await db.select().from(agentIssueHistory))[0]).toMatchObject({
      action: "excluded",
      actorId: "health-admin",
    });
  });
  it("requires a matching post-release success and reopens on a confirmed recurrence, never a historical replay", async () => {
    const scope = await setup();
    const run = async (minutes: number, version: string | null) => {
      const row = await seedAgentRun({ ...scope, createdAt: ago(minutes) });
      await db.update(agentRuns).set({ releaseVersion: version }).where(eq(agentRuns.id, row.id));
      return row.id;
    };
    const flag = (runId: string) => data("flag", { runId, signal: "delivery" });
    const original = await run(120, null);
    await flag(original);
    await flag(original);
    const [group] = (await overview()).issues;
    expect(group.count).toBe(1);
    const patch = { issueId: group.id, pr: 71, fixVersion: sha, deployedAt: ago(60).toISOString() };
    await data("update", { ...patch, revision: group.revision, status: "pending" });
    const pending = (await issue(group.id)).issue;
    const verify = { ...patch, revision: pending.revision, status: "verified" };
    expect((await post("update", verify)).status).toBe(400);
    const pass = (runId: string) =>
      post("review", { issueId: group.id, revision: pending.revision, runId, verdict: "passed" });
    expect((await pass(await run(70, sha))).status).toBe(400);
    expect((await pass(await run(50, null))).status).toBe(400);
    expect((await pass(await run(50, "0123456"))).status).toBe(400);
    const good = await run(50, sha);
    expect((await pass(good)).status).toBe(200);
    const ready = await issue(group.id);
    expect(ready.checks.map((r) => r.id)).toEqual([good]);
    expect(ready.issue).toMatchObject({ count: 1, passed: 1 });
    await data("update", { ...verify, revision: ready.issue.revision });
    await flag(await run(75, sha));
    expect((await issue(group.id)).issue.status).toBe("verified");
    await flag(await run(10, sha));
    const reopened = (await issue(group.id)).issue;
    expect(reopened).toMatchObject({ count: 3, status: "open" });
    expect((await post("update", { ...verify, revision: reopened.revision })).status).toBe(400);
    expect(
      await db.select().from(agentIssueHistory).where(eq(agentIssueHistory.action, "recurrence")),
    ).toHaveLength(1);
  });
  it("rejects an unscanned regression, and invalidates a pass if matching evidence arrives late", async () => {
    const scope = await setup();
    const slow = (runId: string) =>
      seedAgentStep({ runId, turnIndex: 0, responseContent: { anomalies: ["SLOW_TTFC"] } });
    const original = await seedAgentRun(scope);
    await slow(original.id);
    const [a, b] = await Promise.all([overview(), overview()]);
    expect([a.flagged, b.flagged]).toEqual([1, 1]);
    const [group] = a.issues;
    const patch = {
      issueId: group.id,
      fixVersion: sha,
      deployedAt: ago(60).toISOString(),
      pr: null,
    };
    await data("update", { ...patch, revision: group.revision, status: "pending" });
    const [bad, good] = await db
      .insert(agentRuns)
      .values([1, 2].map(() => ({ ...scope, status: "completed" as const, releaseVersion: sha })))
      .returning();
    const pass = async (runId: string) =>
      post("review", {
        issueId: group.id,
        revision: (await issue(group.id)).issue.revision,
        verdict: "passed",
        runId,
      });
    await slow(bad.id);
    expect((await pass(bad.id)).status).toBe(400);
    expect((await pass(good.id)).status).toBe(200);
    const verify = async () =>
      post("update", {
        ...patch,
        revision: (await issue(group.id)).issue.revision,
        status: "verified",
      });
    expect((await verify()).status).toBe(200);
    await slow(good.id);
    expect((await verify()).status).toBe(400);
    await db.execute(sql`UPDATE agent_health_cursor SET scanned_at=now()-interval '1 minute'`);
    expect((await overview()).issues[0]).toMatchObject({ count: 3, passed: 0, status: "pending" });
    expect((await issue(group.id)).samples.map((s) => s.id)).toContain(good.id);
  });

  it("keeps skill checks separate, and revoking or deleting the last sample returns to pending", async () => {
    const scope = await setup();
    const skill = "photo-to-oil-painting";
    for (const selectedSkillId of [skill, "launch-campaign-pack", null]) {
      const run = await seedAgentRun({ ...scope, selectedSkillId });
      await data("flag", { runId: run.id, signal: "delivery" });
    }
    const groups = (await overview()).issues;
    expect(groups).toHaveLength(3);
    const group = groups.find((g) => g.fingerprint.includes(skill))!;
    const [good, wrong] = await db
      .insert(agentRuns)
      .values(
        [skill, null].map((selectedSkillId) => ({
          ...scope,
          selectedSkillId,
          status: "completed" as const,
          releaseVersion: sha,
        })),
      )
      .returning();
    const info = async () => ({
      issueId: group.id,
      revision: (await issue(group.id)).issue.revision,
    });
    const update = async (status: string) =>
      data("update", {
        ...(await info()),
        status,
        fixVersion: sha,
        deployedAt: ago(60).toISOString(),
        pr: null,
      });
    await update("pending");
    expect(
      (await post("review", { ...(await info()), verdict: "passed", runId: wrong.id })).status,
    ).toBe(400);
    for (const remove of ["revoke", "delete"]) {
      await data("review", { ...(await info()), verdict: "passed", runId: good.id });
      await update("verified");
      if (remove === "revoke")
        await data("review", { ...(await info()), verdict: "excluded", runId: good.id });
      else await db.delete(agentRuns).where(eq(agentRuns.id, good.id));
      expect((await issue(group.id)).issue).toMatchObject({ status: "pending", passed: 0 });
    }
  });

  it("rechecks late legacy callbacks outside the run overlap and refuses a pending generation as proof", async () => {
    const scope = await setup();
    const old = await seedAgentRun({ ...scope, createdAt: ago(130) });
    await data("flag", { runId: old.id, signal: "delivery" });
    const [group] = (await overview()).issues;
    await data("update", {
      issueId: group.id,
      revision: group.revision,
      pr: null,
      fixVersion: sha,
      deployedAt: ago(90).toISOString(),
      status: "pending",
    });
    const [run] = await db
      .insert(agentRuns)
      .values({
        ...scope,
        status: "completed",
        releaseVersion: sha,
        createdAt: ago(50),
        updatedAt: ago(30),
      })
      .returning();
    const [task] = await db
      .insert(generationTasks)
      .values({
        ...scope,
        source: "agent",
        provider: "test",
        providerModel: "test",
        type: "image_generate",
        requestPayload: {},
        status: "running",
      })
      .returning();
    await seedAgentEvent({
      ...scope,
      runId: run.id,
      type: "tool_status",
      payload: { taskId: task.id, status: "pending" },
    });
    const review = {
      issueId: group.id,
      revision: (await issue(group.id)).issue.revision,
      runId: run.id,
      verdict: "passed",
    };
    expect((await post("review", review)).status).toBe(400);
    await db
      .update(generationTasks)
      .set({ status: "failed" })
      .where(eq(generationTasks.id, task.id));
    await db.execute(sql`UPDATE agent_health_cursor SET scanned_at=now()-interval '1 minute'`);
    const result = await overview({ signal: "generation" });
    expect(result.runs.map((r) => r.id)).toEqual([run.id]);
    expect((await post("review", review)).status).toBe(400);
  });
  it("keeps the summary independent of stable pagination and handles an empty window", async () => {
    const scope = await setup();
    await db.insert(agentRuns).values(
      Array.from({ length: 23 }, () => ({
        ...scope,
        createdAt: ago(15),
        status: "cancelled" as const,
      })),
    );
    const first = await overview();
    expect(first).toMatchObject({ total: 23, matches: 23, users: 1 });
    const second = await overview({ page: 2, to: first.buckets.at(-1)?.end });
    expect(second.runs).toHaveLength(3);
    expect(new Set([...first.runs, ...second.runs].map((r) => r.id)).size).toBe(23);
    expect(await overview({ to: ago(100).toISOString() })).toMatchObject({
      total: 0,
      flagged: 0,
      runs: [],
    });
  });
});
