import { randomUUID } from "node:crypto";
import {
  createNodeFlowDocument,
  type FlowApproval,
  flowPlanDigest,
  flowProposalKey,
  flowRunCaps,
  getFlowAgentNodeRevision,
  nodeFlowDocumentSchema,
  planNodeFlowGroupExecution,
  type RequestFlowRunAction,
} from "@repo/shared";
import { eq, sql } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { authAdminUserIds } from "../auth-admin-ids";
import { db } from "../db";
import {
  agentEvents,
  agentMessages,
  agentRuns,
  balanceLedger,
  flowRunSteps,
  flowRuns,
  generationTasks,
  projects,
  user,
} from "../db/schema";
import { env } from "../env";
import { createTestProject, createTestUser } from "../test/setup";
import {
  advanceFlowRun,
  approveFlowRun,
  type FlowCheckpoint,
  listFlowRuns,
  startFlowSweep,
  stopFlowRun,
} from "./flow-runs";
import {
  finalizeGenerationTaskFailure,
  finalizeGenerationTaskSuccess,
} from "./generation-task-finalization";
import * as pricing from "./generation-task-pricing";
import { resolveMediaKeys } from "./media-storage-normalize";
import { mediaCdnUrl } from "./media-url";

vi.mock("../middleware/services", async (original) => ({
  ...(await original<typeof import("../middleware/services")>()),
  getDefaultAIService: () => ({ canExecuteProvider: () => true, canExecuteModel: () => true }),
}));
const originalFlag = env.FLOW_SERVER_RUNS;
beforeEach(() => {
  env.FLOW_SERVER_RUNS = "true";
  vi.stubEnv("SELF_HOST_MODE", "false");
});
afterEach(() => {
  env.FLOW_SERVER_RUNS = originalFlag;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function fixture(count: 1 | 2 = 1, agent = false, existingOwner?: string) {
  const owner = existingOwner ?? (await createTestUser({ balanceMicroUsd: 50_000_000 })).id;
  const { id: projectId } = await createTestProject(owner);
  const doc = createNodeFlowDocument();
  for (const id of ["a", "b", "v"])
    doc.nodes.push({
      type: id === "v" ? "video" : "image",
      id,
      title: id,
      position: { x: 0, y: 0 },
      draft: { prompt: "a garden", count: id === "a" ? count : 1 },
      media: null,
      origin: null,
    });
  doc.edges = [
    { id: "ab", source: "a", target: "b" },
    { id: "bv", source: "b", target: "v" },
  ];
  doc.groups = [{ id: "g", title: "test", color: "blue", nodeIds: ["v", "b", "a"] }];
  await db
    .update(projects)
    .set({ editorType: "flow", canvasData: nodeFlowDocumentSchema.parse(doc) })
    .where(eq(projects.id, projectId));
  const plan = planNodeFlowGroupExecution(doc, "g", {
    billingEnabled: process.env.SELF_HOST_MODE !== "true",
  })!;
  expect(plan.reasons).toEqual([]);
  const input: FlowApproval = {
    projectId,
    groupId: "g",
    revision: 0,
    seen: 0,
    approvalId: randomUUID(),
    digest: await flowPlanDigest(plan),
    caps: flowRunCaps(plan),
    total: plan.totalMicroUsd!,
  };
  if (agent) {
    const runId = randomUUID();
    const proposal: RequestFlowRunAction = {
      _type: "request_flow_run",
      runId,
      projectId,
      toolCallId: "nodes",
      nodeIds: ["v", "b", "a"],
      regenerate: true,
      automaticRedo: true,
      followUp: "Check the shot",
      expectedRevisions: Object.fromEntries(
        doc.nodes.map((n) => [n.id, getFlowAgentNodeRevision(n)]),
      ),
    };
    await db.insert(agentRuns).values({ id: runId, userId: owner, projectId, status: "completed" });
    await db
      .insert(agentEvents)
      .values({ runId, userId: owner, projectId, type: "flow_proposal", payload: proposal });
    input.groupId = flowProposalKey(proposal);
    input.proposal = proposal;
    input.baselines = { v: null, b: null, a: null };
  }
  const id = agent ? "" : await approveFlowRun(owner, input);
  return {
    id,
    owner,
    projectId,
    doc,
    input,
    read: async () => (await listFlowRuns(owner, projectId)).runs[0]!,
    stored: async () =>
      nodeFlowDocumentSchema.parse(
        resolveMediaKeys(
          (await db.select().from(projects).where(eq(projects.id, projectId)))[0]!.canvasData,
        ),
      ),
  };
}

async function expire() {
  await db
    .update(flowRuns)
    .set({ dueAt: sql`now()`, leaseUntil: sql`now()-interval '1 second'` })
    .where(eq(flowRuns.status, "active"));
}
async function settle(projectId: string, fail = false) {
  const [task] = await db
    .update(generationTasks)
    .set({ status: "running", attemptCount: 1, startedAt: new Date() })
    .where(sql`project_id=${projectId} and status='queued'`)
    .returning();
  if (!task) return false;
  const running = { ...task, status: "running" as const };
  const r2Key = `generation-results/${task.id}/output.${task.type === "video_generate" ? "mp4" : "png"}`;
  const asset = {
    r2Key,
    r2Url: mediaCdnUrl(r2Key),
    width: 1536,
    height: 864,
    fileSize: 45678,
    mimeType: "image/png",
  };
  if (fail)
    await finalizeGenerationTaskFailure(running, {
      errorCode: "TEST_FAILURE",
      errorMessage: "failed",
      durationMs: 1,
    });
  else
    await finalizeGenerationTaskSuccess(
      running,
      task.type === "video_generate"
        ? {
            durationMs: 1,
            video: { ...asset, duration: 4, resolution: null, mimeType: "video/mp4" },
          }
        : { durationMs: 1, images: [asset] },
    );
  return true;
}

async function drain(projectId: string, point?: FlowCheckpoint) {
  const crashed = new Set<string>();
  for (let i = 0; i < 14; i++) {
    await expire();
    const tick = () =>
      advanceFlowRun((where, id) => {
        if (!crashed.has(id) && where === point) {
          crashed.add(id);
          throw new Error("crash");
        }
      });
    const pass = await Promise.allSettled([tick(), tick()]);
    for (const r of pass)
      if (r.status === "rejected" && r.reason.message !== "crash") throw r.reason;
    await settle(projectId);
    const [run] = await db.select().from(flowRuns).where(eq(flowRuns.projectId, projectId));
    if (run.finishedAt) break;
  }
  if (point) expect(crashed.size).toBe(["finished", "projected"].includes(point) ? 1 : 3);
}

it.each(["prepared", "admission", "admitted", "projected", "finished"] as const)(
  "finishes without the browser with two consumers and a crash at %s",
  async (point) => {
    const f = await fixture();
    await drain(f.projectId, point);
    const run = await f.read();
    expect(run.status, JSON.stringify(run)).toBe("completed");
    const stored = await f.stored();
    expect(stored.revision).toBe(1);
    expect(stored.runs.map((r) => r.nodeId)).toEqual(["a", "b", "v"]);
    const tasks = await db.select().from(generationTasks).orderBy(generationTasks.createdAt);
    expect(tasks).toHaveLength(3);
    expect(JSON.stringify(tasks[1].requestPayload)).toContain(tasks[0].results![0].url);
    expect(JSON.stringify(tasks[2].requestPayload)).toContain(tasks[1].results![0].url);
    expect(stored.nodes.map((n) => n.media?.id)).toEqual(tasks.map((t) => t.results![0].mediaId));
    expect(new Set(stored.runs.map((r) => r.id))).toEqual(new Set(tasks.map((t) => t.id)));
    const ledger = await db.select().from(balanceLedger);
    expect(ledger).toHaveLength(3);
    expect(ledger.reduce((n, r) => n - r.amountMicroUsd, 0)).toBe(f.input.total);
    expect(await approveFlowRun(f.owner, f.input)).toBe(f.id);
    expect(await advanceFlowRun()).toBe(false);
  },
);

it("deduplicates approvals, refuses a different command and another stale start", async () => {
  const f = await fixture();
  expect(await approveFlowRun(f.owner, f.input)).toBe(f.id);
  await expect(approveFlowRun(f.owner, { ...f.input, total: 1 })).rejects.toMatchObject({
    code: "IDEMPOTENCY_KEY_REUSED",
  });
  await expect(
    approveFlowRun(f.owner, { ...f.input, approvalId: randomUUID() }),
  ).rejects.toMatchObject({ code: "FLOW_CHANGED" });
});
it("canary starts runs for admin accounts only and still finishes accepted ones", async () => {
  const f = await fixture();
  const start = () => approveFlowRun(f.owner, { ...f.input, approvalId: randomUUID() });
  env.FLOW_SERVER_RUNS = "canary";
  await expect(start()).rejects.toMatchObject({ code: "FLOW_DISABLED" });
  expect((await listFlowRuns(f.owner, f.projectId)).enabled).toBe(false);
  await drain(f.projectId);
  expect((await f.read()).status).toBe("completed");
  authAdminUserIds.push(f.owner);
  try {
    expect((await listFlowRuns(f.owner, f.projectId)).enabled).toBe(true);
    await expect(start()).rejects.toMatchObject({ code: "FLOW_CHANGED" });
  } finally {
    authAdminUserIds.splice(authAdminUserIds.indexOf(f.owner), 1);
  }
});
it("the sweep speeds up when the switch is set after it starts", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const sweep = startFlowSweep();
  try {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await fixture();
    const admitted = () => db.select().from(generationTasks);
    env.FLOW_SERVER_RUNS = "false";
    vi.advanceTimersByTime(2500);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await admitted()).toHaveLength(0);
    env.FLOW_SERVER_RUNS = "canary";
    vi.advanceTimersByTime(2500);
    await vi.waitFor(async () => expect(await admitted()).toHaveLength(1), 4000);
  } finally {
    await sweep();
    vi.useRealTimers();
  }
});
it.each(["before", "after"] as const)(
  "Stop %s admission prevents further spending",
  async (when) => {
    const f = await fixture();
    if (when === "before")
      await expect(
        advanceFlowRun((p) => {
          if (p === "prepared") throw new Error("lost");
        }),
      ).rejects.toThrow("lost");
    else await advanceFlowRun();
    await stopFlowRun(f.owner, f.projectId, f.id);
    await advanceFlowRun();
    await db.update(flowRuns).set({ dueAt: sql`now()` }).where(eq(flowRuns.status, "stopping"));
    await advanceFlowRun();
    expect((await f.read()).status).toBe("stopped");
    const tasks = await db.select().from(generationTasks);
    expect(tasks).toHaveLength(when === "before" ? 0 : 1);
    if (when === "after")
      expect(tasks[0]).toMatchObject({ status: "cancelled", chargedMicroUsd: 0 });
  },
);
it.each(["edit", "delete", "move"])("preserves %s while a paid step settles", async (change) => {
  const f = await fixture();
  await advanceFlowRun();
  const doc = f.doc;
  if (change === "delete") {
    doc.nodes = doc.nodes.slice(1);
    doc.edges = doc.edges.slice(1);
    doc.groups![0].nodeIds = ["b", "v"];
  } else if (change === "edit") doc.nodes[1].draft.prompt = "new scene";
  else doc.nodes[1].position.x = 43;
  await db
    .update(projects)
    .set({ name: "Saved", canvasData: { ...doc, revision: 1 } })
    .where(eq(projects.id, f.projectId));
  await drain(f.projectId);
  const run = await f.read();
  const stored = await f.stored();
  expect(run.status).toBe(change === "move" ? "completed" : "review");
  expect(run.steps[0].receipt).toMatchObject({ results: [expect.anything()] });
  if (change === "delete") {
    expect(stored.nodes.some((n) => n.id === "a")).toBe(false);
    expect(run.steps[0].attached).toBe(false);
  }
  if (change === "edit") {
    expect(stored.nodes[1].draft.prompt).toBe("new scene");
    expect(stored.runs).toHaveLength(1);
  }
  if (change === "move") {
    expect(stored.nodes[1].position.x).toBe(43);
    expect(stored.runs).toHaveLength(3);
  }
});
it("stops at QUOTE_CHANGED without a second reservation", async () => {
  const f = await fixture();
  await advanceFlowRun();
  await settle(f.projectId);
  const quote = pricing.getTaskQuote;
  vi.spyOn(pricing, "getTaskQuote").mockImplementation(async (...args) => {
    const q = await quote(...args);
    return q ? { ...q, microUsd: q.microUsd + 1 } : null;
  });
  await drain(f.projectId);
  expect(await f.read()).toMatchObject({ status: "review", reason: "QUOTE_CHANGED" });
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
});

async function pauseAfterFirstStep() {
  const f = await fixture(1, true);
  f.id = await approveFlowRun(f.owner, f.input);
  await advanceFlowRun();
  await settle(f.projectId);
  await db.update(user).set({ balanceMicroUsd: 0 }).where(eq(user.id, f.owner));
  await expire();
  await advanceFlowRun();
  expect(await f.read()).toMatchObject({
    status: "active",
    reason: "INSUFFICIENT_BALANCE",
    remainingMicroUsd: f.input.total - f.input.caps[0].amount,
  });
  expect(await advanceFlowRun()).toBe(false);
  return f;
}

it("retries a paused step without consuming retries or making duplicate charges", async () => {
  const f = await pauseAfterFirstStep();
  for (let i = 0; i < 5; i++) {
    await expire();
    await advanceFlowRun();
  }
  const [waiting] = await db.select().from(flowRunSteps).where(eq(flowRunSteps.phase, "prepared"));
  expect(waiting.failures).toBe(0);
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
  await db.update(user).set({ balanceMicroUsd: f.input.total }).where(eq(user.id, f.owner));
  await expire();
  await Promise.all([advanceFlowRun(), advanceFlowRun()]);
  expect(await f.read()).toMatchObject({ status: "active", reason: null });
  await drain(f.projectId);
  expect((await f.read()).status).toBe("completed");
  const ledger = await db.select().from(balanceLedger);
  expect(ledger).toHaveLength(3);
  expect(ledger.reduce((sum, row) => sum - row.amountMicroUsd, 0)).toBe(f.input.total);
});

it("a paused run releases the lane and capacity for the same user's other work", async () => {
  const f = await pauseAfterFirstStep();
  await db.update(user).set({ balanceMicroUsd: f.input.total }).where(eq(user.id, f.owner));
  const other = await fixture(1, false, f.owner);
  await advanceFlowRun();
  expect((await other.read()).steps[0].phase).toBe("admitted");
  expect(await f.read()).toMatchObject({ status: "active", reason: "INSUFFICIENT_BALANCE" });
});

it.each(["stop", "timeout", "change"])("ends a paused run on %s", async (end) => {
  const f = await pauseAfterFirstStep();
  if (end === "stop") await stopFlowRun(f.owner, f.projectId, f.id);
  if (end === "timeout") {
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 86400001);
  }
  if (end === "change") {
    f.doc.nodes[1].draft.prompt = "a new shot";
    await db.update(projects).set({ canvasData: f.doc }).where(eq(projects.id, f.projectId));
  }
  await db.update(user).set({ balanceMicroUsd: f.input.total }).where(eq(user.id, f.owner));
  await expire();
  await advanceFlowRun();
  expect(await f.read()).toMatchObject({
    status: end === "stop" ? "stopped" : "review",
    reason: end === "stop" ? null : end === "change" ? "FLOW_CHANGED" : "INSUFFICIENT_BALANCE",
  });
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
});
it("keeps self-host reservations at zero", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  const f = await fixture();
  await drain(f.projectId);
  expect((await f.read()).status).toBe("completed");
  expect(await db.select().from(balanceLedger)).toHaveLength(0);
});
it("bounds settled charges by the approved sum under duplicate sweeps, failure and partial delivery", async () => {
  await fc.assert(
    fc.asyncProperty(fc.boolean(), fc.integer({ min: 0, max: 3 }), async (batch, failAt) => {
      const f = await fixture(batch ? 2 : 1);
      for (let i = 0; i < 4; i++) {
        await expire();
        await Promise.all([advanceFlowRun(), advanceFlowRun()]);
        await settle(f.projectId, failAt === i);
      }
      const run = await f.read();
      expect(["completed", "partial", "failed"]).toContain(run.status);
      const all = await db.select().from(flowRunSteps).where(eq(flowRunSteps.runId, f.id));
      expect(all.reduce((sum, s) => sum + s.approvedMicroUsd, 0)).toBe(f.input.total);
      expect(run.steps.reduce((sum, s) => sum + (s.charged ?? 0), 0)).toBeLessThanOrEqual(
        f.input.total,
      );
      for (const s of run.steps)
        expect(s.charged ?? 0).toBeLessThanOrEqual(
          all.find((x) => x.nodeId === s.nodeId)!.approvedMicroUsd,
        );
    }),
    { numRuns: 8, seed: 9417 },
  );
});

it("fences a slow admission when Stop wins during preparation", async () => {
  const f = await fixture();
  await advanceFlowRun(async (point) => {
    if (point === "prepared") await stopFlowRun(f.owner, f.projectId, f.id);
  });
  await advanceFlowRun();
  expect((await f.read()).status).toBe("stopped");
  expect(await db.select().from(generationTasks)).toHaveLength(0);
  expect(await db.select().from(balanceLedger)).toHaveLength(0);
});

it("preserves a concurrent user save across the final projection transaction", async () => {
  const f = await fixture();
  for (let i = 0; i < 3; i++) {
    await expire();
    await advanceFlowRun();
    await settle(f.projectId);
  }
  await expire();
  let save: Promise<unknown> | undefined;
  await advanceFlowRun((point) => {
    if (point === "projected") {
      const edited = structuredClone(f.doc);
      edited.nodes[0].title = "Updated";
      save = db
        .update(projects)
        .set({ canvasData: { ...edited, revision: 1 } })
        .where(sql`id=${f.projectId} AND canvas_data->>'revision'='0'`)
        .returning()
        .execute();
    }
  });
  expect(await save).toEqual([]);
  const fresh = await f.stored();
  fresh.nodes[0].title = "Updated";
  await db
    .update(projects)
    .set({ canvasData: { ...fresh, revision: 2 } })
    .where(sql`id=${f.projectId} AND canvas_data->>'revision'='1'`);
  const stored = await f.stored();
  expect(stored.nodes[0].title).toBe("Updated");
  expect(stored.runs).toHaveLength(3);
});

it("retains one Workflow outbox row when dispatch loses its response", async () => {
  const dispatch = await import("./generation-runtime-dispatch");
  const { generationDispatchOutbox } = await import("../db/schema");
  const previous = env.GENERATION_EXECUTION_ENGINE;
  try {
    env.GENERATION_EXECUTION_ENGINE = "cloudflare_workflow";
    const lost = vi
      .spyOn(dispatch, "dispatchGenerationTask")
      .mockRejectedValue(new Error("lost response"));
    await fixture();
    await advanceFlowRun();
    await expire();
    await advanceFlowRun();
    expect(lost).toHaveBeenCalledTimes(1);
    expect(await db.select().from(generationTasks)).toHaveLength(1);
    expect(await db.select().from(balanceLedger)).toHaveLength(1);
    expect(await db.select().from(generationDispatchOutbox)).toHaveLength(1);
  } finally {
    env.GENERATION_EXECUTION_ENGINE = previous;
  }
});

it.each(["prepared", "admission", "admitted", "projected", "finished"] as const)(
  "persists one Agent report without a tab after a crash at %s",
  async (point) => {
    const f = await fixture(1, true);
    const ids = await Promise.all(
      [f.input, { ...f.input, approvalId: randomUUID() }].map((input) =>
        approveFlowRun(f.owner, input),
      ),
    );
    expect(ids[0]).toBe(ids[1]);
    await drain(f.projectId, point);
    expect(await approveFlowRun(f.owner, f.input)).toBe(ids[0]);
    expect((await f.read()).status).toBe("completed");
    const reports = await db.select().from(agentMessages);
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      id: ids[0],
      role: "user",
      content: [
        {
          type: "flow_run",
          automaticRedo: true,
          followUp: "Check the shot",
          nodes: ["a", "b", "v"].map((nodeId) => ({ nodeId, title: nodeId, result: "succeeded" })),
        },
      ],
    });
    expect(await db.select().from(agentRuns)).toHaveLength(1);
    expect(await db.select().from(generationTasks)).toHaveLength(3);
  },
);
it("rejects forged proposals, stale baselines and node revisions, and a different owner", async () => {
  const f = await fixture(1, true);
  const other = await createTestUser();
  await expect(approveFlowRun(other.id, f.input)).rejects.toMatchObject({ status: 404 });
  await expect(listFlowRuns(other.id, f.projectId)).rejects.toMatchObject({ status: 404 });
  for (const change of [
    { automaticRedo: false },
    { followUp: "other" },
    { regenerate: false },
    { nodeIds: ["a"] },
    { expectedRevisions: {} },
    { runId: randomUUID() },
  ]) {
    const proposal = { ...f.input.proposal!, ...change };
    await expect(
      approveFlowRun(f.owner, { ...f.input, proposal, groupId: flowProposalKey(proposal) }),
    ).rejects.toMatchObject({ code: "FLOW_CHANGED" });
  }
  await expect(
    approveFlowRun(f.owner, { ...f.input, baselines: { a: "old" } }),
  ).rejects.toMatchObject({ code: "FLOW_CHANGED" });
  f.doc.nodes[0].title = "new";
  await db.update(projects).set({ canvasData: f.doc }).where(eq(projects.id, f.projectId));
  await expect(approveFlowRun(f.owner, f.input)).rejects.toMatchObject({ code: "FLOW_CHANGED" });
  expect(await db.select().from(flowRuns)).toHaveLength(0);
});
it("reports real failures and blocked descendants even if nodes disappear", async () => {
  const f = await fixture(1, true);
  await approveFlowRun(f.owner, f.input);
  await advanceFlowRun();
  await settle(f.projectId, true);
  await db
    .update(projects)
    .set({ canvasData: createNodeFlowDocument() })
    .where(eq(projects.id, f.projectId));
  await drain(f.projectId);
  expect((await db.select().from(agentMessages))[0]?.content).toMatchObject([
    {
      nodes: [
        { title: "a", result: "failed", error: "TEST_FAILURE" },
        { title: "b", result: "not_started" },
        { title: "v", result: "not_started" },
      ],
    },
  ]);
});
