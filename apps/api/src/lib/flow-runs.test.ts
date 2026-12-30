import { randomUUID } from "node:crypto";
import {
  createNodeFlowDocument,
  type FlowApproval,
  flowPlanDigest,
  flowProposalKey,
  flowRegenerationBaselines,
  flowRunCaps,
  getFlowAgentNodeRevision,
  nodeFlowDocumentSchema,
  planNodeFlowGroupExecution,
  type RequestFilmAudioAction,
  type RequestFlowRunAction,
} from "@repo/shared";
import { eq, isNull, sql } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { authAdminUserIds } from "../auth-admin-ids";
import { db, getDb } from "../db";
import {
  agentEvents,
  agentMessages,
  agentRuns,
  balanceLedger,
  flowRunSteps,
  flowRuns,
  generationTasks,
  projects,
  ttsRequests,
  user,
} from "../db/schema";
import { env } from "../env";
import * as services from "../middleware/services";
import { MockR2Service } from "../test/mocks";
import { createTestProject, createTestUser } from "../test/setup";
import * as clips from "./audio-clip-provider";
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
import * as policy from "./generation-task-service-helpers";
import { appLogger } from "./logger";
import * as byok from "./media-byok-context";
import { resolveMediaKeys } from "./media-storage-normalize";
import { mediaCdnUrl } from "./media-url";
import * as requests from "./tts-requests";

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
  vi.unstubAllGlobals();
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
    .where(isNull(flowRuns.finishedAt));
}
async function settle(projectId: string, fail = false) {
  const [task] = await db
    .update(generationTasks)
    .set({ status: "running", attemptCount: 1, startedAt: new Date() })
    .where(
      sql`id=(select id from generation_tasks where project_id=${projectId} and status='queued' order by created_at limit 1)`,
    )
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
it("retries a failed probe, skips future and leased runs, then claims an expired lease", async () => {
  const future = await fixture();
  const leased = await fixture();
  await db
    .update(flowRuns)
    .set({ dueAt: sql`now()+interval '1 hour'` })
    .where(eq(flowRuns.id, future.id));
  await db
    .update(flowRuns)
    .set({ lease: randomUUID(), leaseUntil: sql`now()+interval '1 hour'` })
    .where(eq(flowRuns.id, leased.id));
  const error = new Error("probe failed");
  const log = vi.spyOn(appLogger, "error").mockImplementation(() => {});
  const probes = vi.spyOn(getDb(), "execute").mockRejectedValueOnce(error);
  const transactions = vi.spyOn(getDb(), "transaction");
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const sweep = startFlowSweep();
  try {
    await vi.waitFor(() => expect(log).toHaveBeenCalledWith({ err: error }, "Flow sweep failed"));
    await vi.waitFor(() => {
      vi.advanceTimersByTime(2500);
      expect(probes).toHaveBeenCalledTimes(3);
    });
    await sweep.pause();
    expect(transactions).not.toHaveBeenCalled();
    await db.update(flowRuns).set({ leaseUntil: sql`now()` }).where(eq(flowRuns.id, leased.id));
    sweep.resume();
    await vi.waitFor(
      async () => expect((await leased.read()).steps[0].phase).toBe("admitted"),
      4000,
    );
    expect((await future.read()).steps[0].phase).toBe("waiting");
  } finally {
    await sweep();
    vi.useRealTimers();
  }
});

it.each(["pause", "stop"])(
  "drains a pending probe on %s without starting lanes",
  async (action) => {
    await fixture();
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    let sweep: ReturnType<typeof startFlowSweep> | undefined;
    try {
      const probes = vi.spyOn(getDb(), "execute");
      const transactions = vi.spyOn(getDb(), "transaction");
      const drained = vi.fn();
      const pending = await db.transaction(async (tx) => {
        await tx.execute(sql`lock table flow_runs in access exclusive mode`);
        sweep = startFlowSweep();
        vi.advanceTimersByTime(7500);
        expect(probes).toHaveBeenCalledOnce();
        const done = (action === "pause" ? sweep.pause() : sweep()).then(drained);
        await new Promise((resolve) => setImmediate(resolve));
        expect(drained).not.toHaveBeenCalled();
        return { done };
      });
      await pending.done;
      expect(drained).toHaveBeenCalledOnce();
      expect(transactions).toHaveBeenCalledOnce();
    } finally {
      await sweep?.();
      vi.useRealTimers();
    }
  },
);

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
  const quote = vi.spyOn(pricing, "getTaskQuote");
  const moderation = vi.spyOn(policy, "assertGenerationPromptModerated");
  for (let i = 0; i < 5; i++) {
    await expire();
    await advanceFlowRun();
  }
  const [waiting] = await db.select().from(flowRunSteps).where(eq(flowRunSteps.phase, "prepared"));
  expect(waiting.failures).toBe(0);
  expect(quote).not.toHaveBeenCalled();
  expect(moderation).not.toHaveBeenCalled();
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
async function parallelFixture(pictures: number) {
  const owner = (await createTestUser({ balanceMicroUsd: 50_000_000 })).id;
  const { id: projectId } = await createTestProject(owner);
  const doc = createNodeFlowDocument();
  const ids = Array.from({ length: pictures }, (_, index) => `p${index}`);
  for (const id of [...ids, "clip"])
    doc.nodes.push({
      type: id === "clip" ? "video" : "image",
      id,
      title: id,
      position: { x: 0, y: 0 },
      draft: { prompt: "a garden", count: 1 },
      media: null,
      origin: null,
    });
  doc.edges = [{ id: "clip-source", source: "p0", target: "clip" }];
  doc.groups = [{ id: "g", title: "test", color: "blue", nodeIds: [...ids, "clip"] }];
  await db
    .update(projects)
    .set({ editorType: "flow", canvasData: nodeFlowDocumentSchema.parse(doc) })
    .where(eq(projects.id, projectId));
  const plan = planNodeFlowGroupExecution(doc, "g", { billingEnabled: true })!;
  const id = await approveFlowRun(owner, {
    projectId,
    groupId: "g",
    revision: 0,
    seen: 0,
    approvalId: randomUUID(),
    digest: await flowPlanDigest(plan),
    caps: flowRunCaps(plan),
    total: plan.totalMicroUsd!,
  });
  const phases = async () => {
    const [run] = (await listFlowRuns(owner, projectId)).runs;
    return Object.fromEntries(run!.steps.map((step) => [step.nodeId, step.phase]));
  };
  const sweep = async (times: number) => {
    for (let i = 0; i < times; i++) {
      await expire();
      await Promise.all([advanceFlowRun(), advanceFlowRun()]);
    }
  };
  return { id, owner, projectId, total: plan.totalMicroUsd!, phases, sweep };
}

it("makes independent pictures at the same time, four at most, and a clip after its picture", async () => {
  const f = await parallelFixture(5);
  await f.sweep(7);
  expect(await f.phases()).toEqual({
    p0: "admitted",
    p1: "admitted",
    p2: "admitted",
    p3: "admitted",
    p4: "waiting",
    clip: "waiting",
  });
  expect(await db.select().from(generationTasks)).toHaveLength(4);
  for (let i = 0; i < 8; i++) {
    await settle(f.projectId);
    await f.sweep(2);
  }
  const [run] = (await listFlowRuns(f.owner, f.projectId)).runs;
  expect(run?.status).toBe("completed");
  const ledger = await db.select().from(balanceLedger);
  expect(ledger).toHaveLength(6);
  expect(ledger.reduce((sum, row) => sum - row.amountMicroUsd, 0)).toBe(f.total);
});

it("a failed picture blocks only the clip made from it", async () => {
  const f = await parallelFixture(3);
  await f.sweep(5);
  await settle(f.projectId, true);
  await settle(f.projectId);
  await settle(f.projectId);
  await f.sweep(3);
  expect(await f.phases()).toEqual({
    p0: "failed",
    p1: "succeeded",
    p2: "succeeded",
    clip: "blocked",
  });
});

it("keeps a step paused for balance until it can pay, whatever else finishes", async () => {
  const f = await parallelFixture(2);
  const [step] = await db.select().from(flowRunSteps).where(eq(flowRunSteps.nodeId, "p0"));
  const price = step!.approvedMicroUsd;
  await db.update(user).set({ balanceMicroUsd: price }).where(eq(user.id, f.owner));
  await f.sweep(3);
  expect(await f.phases()).toEqual({ p0: "admitted", p1: "prepared", clip: "waiting" });
  await settle(f.projectId);
  await f.sweep(2);
  await db.update(user).set({ balanceMicroUsd: price }).where(eq(user.id, f.owner));
  await f.sweep(3);
  expect(await f.phases()).toEqual({ p0: "succeeded", p1: "admitted", clip: "prepared" });
  const [run] = (await listFlowRuns(f.owner, f.projectId)).runs;
  expect(run).toMatchObject({ status: "active", reason: "INSUFFICIENT_BALANCE" });
});

it("advances while a finished task is being saved to the same project", async () => {
  const f = await parallelFixture(2);
  await db.transaction(async (saving) => {
    await saving.execute(sql`select 1 from projects where id=${f.projectId} for key share`);
    const stuck = new Promise((resolve) => setTimeout(() => resolve("stuck"), 3000));
    expect(await Promise.race([advanceFlowRun(), stuck])).toBe(true);
    await saving.execute(sql`select 1 from "user" where id=${f.owner} for key share`);
  });
  expect((await f.phases()).p0).toBe("admitted");
});

it("stop cancels every task in flight and starts nothing else", async () => {
  const f = await parallelFixture(5);
  await f.sweep(6);
  await stopFlowRun(f.owner, f.projectId, f.id);
  await f.sweep(3);
  const [run] = (await listFlowRuns(f.owner, f.projectId)).runs;
  expect(run?.status).toBe("stopped");
  const tasks = await db.select().from(generationTasks);
  expect(tasks.map((task) => task.status)).toEqual(Array(4).fill("cancelled"));
  const ledger = await db.select().from(balanceLedger);
  expect(ledger.reduce((sum, row) => sum + row.amountMicroUsd, 0)).toBe(0);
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

async function filmFixture(count = 3, music = true) {
  const { id: owner } = await createTestUser({ balanceMicroUsd: 300000 });
  const { id: projectId } = await createTestProject(owner);
  vi.stubEnv("FAL_KEY", "test");
  vi.stubEnv("APIMART_API_KEY", "test");
  const storage = new MockR2Service();
  vi.spyOn(services, "getDefaultR2Service").mockReturnValue(storage);
  vi.spyOn(policy, "assertGenerationPromptModerated").mockResolvedValue();
  const voiceSubmit = vi.fn().mockImplementation(async () => ({ request_id: randomUUID() }));
  const voiceStatus = vi.fn().mockImplementation(async (_endpoint, { requestId }) => ({
    status: "COMPLETED",
    request_id: requestId,
  }));
  const result = vi
    .fn()
    .mockResolvedValue({ data: { audio: { url: "https://example.com/voice.mp3" } } });
  vi.spyOn(byok, "getFalClient").mockReturnValue({
    queue: { submit: voiceSubmit, status: voiceStatus, result },
  } as unknown as ReturnType<typeof byok.getFalClient>);
  const submit = vi.spyOn(clips, "submitClip").mockResolvedValue({ taskId: "music-task" });
  const poll = vi.spyOn(clips, "pollClip").mockResolvedValue("waiting");
  const frame = Buffer.alloc(417);
  frame.writeUInt32BE(0xfffb9000);
  const bytes = Buffer.concat(Array(100).fill(frame));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(bytes, { headers: { "content-type": "audio/mpeg" } })),
  );
  const doc = createNodeFlowDocument();
  doc.timeline = { transition: "cut", shots: [] };
  const nodeIds: string[] = [];
  const proposal: RequestFilmAudioAction = {
    _type: "request_film_audio",
    runId: randomUUID(),
    projectId,
    toolCallId: "film",
    expectedRevision: "before",
    lines: [],
    followUp: "Review the film",
    voice: { model: "elevenlabs-v4", voiceId: "Rachel", speed: 1 },
  };
  const base = { position: { x: 0, y: 0 }, media: null, origin: null };
  for (let i = 0; i < count; i++) {
    const nodeId = `clip${i}`;
    const id = `line${i}`;
    proposal.lines.push({ nodeId, text: `original ${i}` });
    nodeIds.push(id);
    doc.timeline.shots.push({ nodeId, voiceoverNodeId: id, trimEnd: 1 });
    doc.nodes.push(
      { ...base, id: nodeId, title: nodeId, type: "video", draft: { prompt: "video", count: 1 } },
      {
        ...base,
        id,
        title: `Narration ${i}`,
        type: "audio",
        draft: { prompt: `edited ${i}`, count: 1, audio: { mode: "voice", ...proposal.voice! } },
        media: i === 0 ? { id: "previous", url: "https://example.com/old.mp3" } : null,
      },
    );
  }
  if (music) {
    nodeIds.push("music");
    proposal.music = { description: "warm piano", durationSeconds: 30, instrumental: true };
    doc.timeline.audio = { musicNodeId: "music" };
    doc.nodes.push({
      ...base,
      id: "music",
      title: "Music",
      type: "audio",
      draft: {
        prompt: "warm piano",
        count: 1,
        audio: { mode: "music", instrumental: true, durationSeconds: 30 },
      },
    });
  }
  doc.nodes.push({ ...doc.nodes[1], id: "unbound" });
  const save = () =>
    db
      .update(projects)
      .set({ editorType: "flow", canvasData: nodeFlowDocumentSchema.parse(doc) })
      .where(eq(projects.id, projectId));
  await save();
  const event = { runId: proposal.runId, projectId, userId: owner };
  await db
    .insert(agentRuns)
    .values({ id: event.runId, userId: owner, projectId, status: "completed" });
  await db.insert(agentEvents).values({ ...event, type: "flow_proposal", payload: proposal });
  await db.insert(agentEvents).values({
    ...event,
    type: "tool_status",
    payload: { toolName: "request_film_audio", toolCallId: "film", status: "success" },
  });
  const groupId = flowProposalKey(proposal);
  const baselines = flowRegenerationBaselines(doc, nodeIds);
  const plan = planNodeFlowGroupExecution(
    doc,
    { id: groupId, title: "", nodeIds, audio: true, regenerate: baselines },
    { billingEnabled: true },
  )!;
  expect(plan.reasons).toEqual([]);
  const input: FlowApproval = {
    projectId,
    groupId,
    proposal,
    nodeIds,
    baselines,
    seen: 0,
    revision: 0,
    approvalId: randomUUID(),
    digest: await flowPlanDigest(plan),
    caps: flowRunCaps(plan),
    total: plan.totalMicroUsd!,
  };
  const list = () => listFlowRuns(owner, projectId);
  const read = async () => (await list()).runs[0]!;
  const stored = async () =>
    nodeFlowDocumentSchema.parse(
      resolveMediaKeys(
        (await db.select().from(projects).where(eq(projects.id, projectId)))[0].canvasData,
      ),
    );
  const start = (patch: Partial<FlowApproval> = {}) =>
    approveFlowRun(owner, { ...input, ...patch });
  const tick = async () => {
    await expire();
    await advanceFlowRun();
    return read();
  };
  const finishMusic = () =>
    poll.mockResolvedValue({ url: "https://example.com/music.mp3", durationSeconds: 30 });
  return {
    owner,
    projectId,
    doc,
    save,
    input,
    proposal,
    read,
    stored,
    list,
    start,
    tick,
    voiceSubmit,
    voiceStatus,
    submit,
    poll,
    finishMusic,
    storage,
  };
}

it("restores only the recorded film proposal and validates binding, baseline and quote", async () => {
  const f = await filmFixture();
  expect((await f.list()).proposal).toEqual(f.proposal);
  await expect(f.start({ proposal: undefined })).rejects.toMatchObject({
    code: "FLOW_INVALID_INPUT",
  });
  await expect(f.start({ proposal: { ...f.proposal, lines: [] } })).rejects.toMatchObject({
    code: "FLOW_CHANGED",
  });
  await expect(
    f.start({
      nodeIds: [...f.input.nodeIds!, "unbound"],
      baselines: { ...f.input.baselines, unbound: null },
    }),
  ).rejects.toMatchObject({ code: "FLOW_CHANGED" });
  await expect(f.start({ baselines: { ...f.input.baselines, line0: null } })).rejects.toMatchObject(
    { code: "FLOW_CHANGED" },
  );
  await expect(f.start({ total: 1 })).rejects.toMatchObject({ code: "QUOTE_CHANGED" });
  await expect(
    f.start({ caps: f.input.caps.map((c) => ({ ...c, amount: 0 })) }),
  ).rejects.toMatchObject({ code: "QUOTE_CHANGED" });
  const id = await f.start();
  expect(await f.start()).toBe(id);
  expect((await f.list()).proposal).toBeUndefined();
});

it("renders edited lines alongside slow music, fits the live cut and reports exact costs", async () => {
  const f = await filmFixture();
  const id = await f.start();
  const run = await f.tick();
  expect(run.steps.map((s) => s.phase)).toEqual([
    "succeeded",
    "succeeded",
    "succeeded",
    "admitted",
  ]);
  expect(f.voiceSubmit.mock.calls.map(([, options]) => options.input.text).sort()).toEqual([
    "edited 0",
    "edited 1",
    "edited 2",
  ]);
  expect(run.steps[3].reserved).toBe(f.input.caps[3].amount);
  expect((await f.stored()).nodes[1].media?.id).toBe("previous");
  await f.tick();
  f.doc.timeline!.transition = "fade";
  await f.save();
  f.finishMusic();
  await f.tick();
  const final = await f.tick();
  expect(final.status).toBe("completed");
  expect(final.steps.every((s) => s.attached && !s.reserved)).toBe(true);
  expect(final.steps.map((s) => s.charged)).toEqual(f.input.caps.map((c) => c.amount));
  const saved = await f.stored();
  expect(saved.timeline?.shots[0].trimEnd).toBeCloseTo(115200 / 44100 + 0.35);
  expect(saved.timeline?.transition).toBe("fade");
  expect(saved.nodes[1].media?.duration).toBeCloseTo(115200 / 44100);
  expect(f.submit).toHaveBeenCalledOnce();
  expect(await db.select().from(generationTasks)).toHaveLength(0);
  expect(
    (await db.select().from(balanceLedger)).reduce((sum, r) => sum - r.amountMicroUsd, 0),
  ).toBe(f.input.total);
  const [message] = await db.select().from(agentMessages).where(eq(agentMessages.id, id));
  expect(message.content).toMatchObject([
    {
      type: "flow_run",
      followUp: "Review the film",
      nodes: ["Narration 0", "Narration 1", "Narration 2", "Music"].map((title) => ({
        title,
        result: "succeeded",
      })),
    },
  ]);
});

it("resumes a stored result after interrupted storage without paying for another synthesis", async () => {
  const f = await filmFixture(1, false);
  vi.spyOn(f.storage, "upload").mockRejectedValueOnce(new Error("interrupted"));
  vi.spyOn(requests, "reconcileTtsUpload").mockRejectedValueOnce(
    new Error("database disconnected"),
  );
  await f.start();
  await f.tick();
  const [request] = await db.select().from(ttsRequests);
  const [step] = await db.select().from(flowRunSteps);
  expect(request.requestKey).toContain(step.submissionKey);
  expect(request.providerAudioUrl).toBeTruthy();
  expect(request.status).toBe("pending");
  expect(await db.select().from(balanceLedger)).toHaveLength(0);
  await db
    .update(ttsRequests)
    .set({ lastAttemptAt: new Date(Date.now() - 121000) })
    .where(eq(ttsRequests.id, request.id));
  await f.tick();
  expect((await f.tick()).status).toBe("completed");
  expect(f.voiceSubmit).toHaveBeenCalledOnce();
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
});

it("does not charge a failed line or block independent lines", async () => {
  const f = await filmFixture(3, false);
  f.voiceStatus.mockImplementationOnce(async (_endpoint, { requestId }) => ({
    status: "COMPLETED",
    request_id: requestId,
    error: "failed",
  }));
  await f.start();
  await f.tick();
  const run = await f.tick();
  expect(run.status).toBe("partial");
  expect(run.steps.filter((s) => s.attached)).toHaveLength(2);
  expect(run.steps.find((s) => s.phase === "failed")).toMatchObject({
    charged: null,
    reserved: 0,
    errorCode: "TTS_GENERATION_FAILED",
  });
  expect(await db.select().from(balanceLedger)).toHaveLength(2);
});

it("stops a polling soundtrack and releases the reservation", async () => {
  const f = await filmFixture(1);
  const id = await f.start();
  await f.tick();
  f.poll.mockImplementationOnce(async () => {
    await stopFlowRun(f.owner, f.projectId, id);
    await advanceFlowRun();
    return { url: "https://example.com/late.mp3", durationSeconds: 30 };
  });
  const run = await f.tick();
  expect(run.status).toBe("stopped");
  expect(run.steps[1]).toMatchObject({ phase: "cancelled", reserved: 0, charged: null });
  expect(f.poll).toHaveBeenCalledOnce();
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
});

it("pauses on insufficient balance and resumes the same voice", async () => {
  const f = await filmFixture(1, false);
  await f.start();
  const balance = (balanceMicroUsd: number) =>
    db.update(user).set({ balanceMicroUsd }).where(eq(user.id, f.owner));
  await balance(0);
  expect(await f.tick()).toMatchObject({
    reason: "INSUFFICIENT_BALANCE",
    status: "active",
    remainingMicroUsd: f.input.total,
  });
  expect(f.voiceSubmit).not.toHaveBeenCalled();
  await balance(f.input.total);
  expect((await f.tick()).reason).toBeNull();
  expect((await f.tick()).status).toBe("completed");
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
});

it("waits at the free minute limit and completes 30 lines plus music", async () => {
  const f = await filmFixture(30);
  await f.start();
  f.finishMusic();
  for (let i = 0; i < 8; i++) await f.tick();
  expect(await db.select().from(ttsRequests)).toHaveLength(30);
  expect((await f.read()).steps.filter((s) => s.phase === "prepared")).toHaveLength(1);
  expect(await advanceFlowRun()).toBe(false);
  await db
    .update(ttsRequests)
    .set({ createdAt: new Date(Date.now() - 61000) })
    .where(eq(ttsRequests.userId, f.owner));
  await f.tick();
  expect((await f.tick()).status).toBe("completed");
  expect(f.voiceSubmit).toHaveBeenCalledTimes(30);
  expect(f.submit).toHaveBeenCalledOnce();
  expect(await db.select().from(balanceLedger)).toHaveLength(31);
});

it("keeps a rewritten line and attaches the other sounds", async () => {
  const f = await filmFixture();
  await f.start();
  await f.tick();
  f.doc.nodes[1].draft.prompt = "new line";
  await f.save();
  f.finishMusic();
  await f.tick();
  const run = await f.tick();
  expect(run).toMatchObject({ status: "review", reason: "FLOW_CHANGED" });
  expect(run.steps.map((s) => s.attached)).toEqual([false, true, true, true]);
  expect((await f.stored()).nodes[1]).toMatchObject({
    draft: { prompt: "new line" },
    media: { id: "previous" },
  });
});

it("stops a rate-limited run immediately without submitting waiting voices", async () => {
  const f = await filmFixture(3, false);
  vi.stubEnv("TTS_RATE_LIMIT_MINUTE", "1");
  const id = await f.start();
  await f.tick();
  expect(await advanceFlowRun()).toBe(false);
  await stopFlowRun(f.owner, f.projectId, id);
  expect(await advanceFlowRun()).toBe(true);
  const run = await f.read();
  expect(run.status).toBe("stopped");
  expect(run.steps.filter((s) => s.phase === "cancelled")).toHaveLength(2);
  expect(f.voiceSubmit).toHaveBeenCalledOnce();
});

it("rejects an increased voice price even after approval", async () => {
  const f = await filmFixture(1, false);
  const id = await f.start();
  await db
    .update(flowRunSteps)
    .set({ approvedMicroUsd: f.input.total - 1 })
    .where(eq(flowRunSteps.runId, id));
  await f.tick();
  expect(await f.tick()).toMatchObject({ status: "review", reason: "QUOTE_CHANGED" });
  expect(f.voiceSubmit).not.toHaveBeenCalled();
  expect(await db.select().from(balanceLedger)).toHaveLength(0);
  expect((await f.stored()).revision).toBe(0);
});

it("skips an edited waiting line and starts every other line", async () => {
  const f = await filmFixture(6, false);
  await f.start();
  await f.tick();
  f.doc.nodes[9].draft.prompt = "new text";
  await f.save();
  await f.tick();
  const run = await f.tick();
  expect(run.steps[4]).toMatchObject({
    phase: "blocked",
    errorCode: "FLOW_CHANGED",
    charged: null,
  });
  expect(run.steps[5]).toMatchObject({ phase: "succeeded", attached: true });
  expect(f.voiceSubmit).toHaveBeenCalledTimes(5);
});

it("fails closed on a lost provider acknowledgement without another submission", async () => {
  const f = await filmFixture(1, false);
  await f.start();
  const [step] = await db.select().from(flowRunSteps);
  await db.transaction(async (tx) => {
    const result = await requests.admitTtsRequest(tx, {
      flowRequestId: step.id,
      userId: f.owner,
      requestKey: step.submissionKey,
      estimatedBytes: 1000,
      chargeMicroUsd: step.approvedMicroUsd,
      now: new Date(Date.now() - 121000),
    });
    expect(result.kind).toBe("admitted");
    await tx.update(flowRunSteps).set({ phase: "admitted" }).where(eq(flowRunSteps.id, step.id));
  });
  const run = await f.tick();
  expect(run.steps[0]).toMatchObject({
    phase: "failed",
    errorCode: "AUDIO_SUBMIT_UNKNOWN",
    charged: null,
    reserved: 0,
  });
  expect(f.voiceSubmit).not.toHaveBeenCalled();
  expect((await f.stored()).revision).toBe(0);
});

it("keeps media lanes available while voice polling is stalled, then pauses and resumes", async () => {
  const f = await filmFixture(4, false);
  await db.update(user).set({ balanceMicroUsd: 50000000 }).where(eq(user.id, f.owner));
  await f.start();
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  f.voiceStatus.mockImplementation(async (_endpoint, { requestId }) => {
    await blocked;
    return { status: "COMPLETED", request_id: requestId };
  });
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const sweep = startFlowSweep();
  try {
    await vi.waitFor(() => expect(f.voiceStatus).toHaveBeenCalledTimes(4), 4000);
    const image = await fixture(1, false, f.owner);
    vi.advanceTimersByTime(2500);
    await vi.waitFor(
      async () => expect((await image.read()).steps[0].phase).toBe("admitted"),
      4000,
    );
    await settle(image.projectId);
    await db.update(flowRuns).set({ dueAt: sql`now()` }).where(eq(flowRuns.id, image.id));
    vi.advanceTimersByTime(2500);
    await vi.waitFor(
      async () => expect((await image.read()).steps[0].phase).toBe("succeeded"),
      4000,
    );
    const pause = sweep.pause();
    release();
    await pause;
    const second = await fixture();
    vi.advanceTimersByTime(2500);
    expect((await second.read()).steps[0].phase).toBe("waiting");
    sweep.resume();
    await vi.waitFor(
      async () => expect((await second.read()).steps[0].phase).toBe("admitted"),
      4000,
    );
  } finally {
    release();
    await sweep();
    vi.useRealTimers();
  }
});

it("bounds shutdown and can recover a persisted voice task after losing the worker", async () => {
  const f = await filmFixture(1, false);
  await f.start();
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  f.voiceStatus.mockImplementationOnce(async (_endpoint, { requestId }) => {
    await blocked;
    return { status: "IN_PROGRESS", request_id: requestId };
  });
  const sweep = startFlowSweep();
  try {
    await vi.waitFor(() => expect(f.voiceStatus).toHaveBeenCalledOnce(), 4000);
    const [request] = await db.select().from(ttsRequests);
    expect(clips.decodeClipReceipt(request.providerAudioUrl!)).toEqual({
      taskId: f.voiceStatus.mock.calls[0][1].requestId,
    });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const stopped = sweep();
    vi.advanceTimersByTime(5000);
    await stopped;
    vi.useRealTimers();
    await db
      .update(ttsRequests)
      .set({ lastAttemptAt: new Date(Date.now() - 121000) })
      .where(eq(ttsRequests.id, request.id));
    await f.tick();
    expect((await f.tick()).status).toBe("completed");
    expect(f.voiceSubmit).toHaveBeenCalledOnce();
    expect(f.voiceStatus.mock.calls[1][1].requestId).toBe(f.voiceStatus.mock.calls[0][1].requestId);
    expect(await db.select().from(balanceLedger)).toHaveLength(1);
  } finally {
    vi.useRealTimers();
    release();
    await sweep();
  }
});

it("does not spend retries on clip poll outages and settles the same task", async () => {
  const f = await filmFixture(1);
  await f.start();
  await f.tick();
  f.poll.mockRejectedValue(new Error("transport down"));
  for (let i = 0; i < 6; i++) await f.tick();
  const [music] = await db.select().from(flowRunSteps).where(eq(flowRunSteps.nodeId, "music"));
  expect(music).toMatchObject({ phase: "admitted", failures: 0 });
  const [request] = await db.select().from(ttsRequests).where(eq(ttsRequests.id, music.id));
  expect(request).toMatchObject({ attemptCount: 1, status: "pending", errorCode: "AUDIO_WAITING" });
  f.finishMusic();
  await f.tick();
  expect((await f.tick()).status).toBe("completed");
  expect(f.submit).toHaveBeenCalledOnce();
  expect(await db.select().from(balanceLedger)).toHaveLength(2);
});

it("expires a processing clip after twenty minutes and projects completed voices", async () => {
  const f = await filmFixture(1);
  await f.start();
  await f.tick();
  await f.tick();
  await db
    .update(ttsRequests)
    .set({ createdAt: new Date(Date.now() - 1200001) })
    .where(eq(ttsRequests.status, "pending"));
  const run = await f.tick();
  expect(run.status).toBe("partial");
  expect(run.steps[0].attached).toBe(true);
  expect(run.steps[1]).toMatchObject({
    phase: "failed",
    errorCode: "AUDIO_TASK_TIMEOUT",
    reserved: 0,
    charged: null,
  });
  expect(f.poll).toHaveBeenCalledOnce();
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
});

it("wakes within a minute when a daily limit rises, clearing its temporary reason", async () => {
  const f = await filmFixture(2, false);
  vi.stubEnv("TTS_DAILY_LIMIT", "1");
  const id = await f.start();
  await f.tick();
  expect(await f.tick()).toMatchObject({ status: "active", reason: "RATE_LIMITED" });
  const [run] = await db.select().from(flowRuns).where(eq(flowRuns.id, id));
  expect(run.dueAt!.getTime() - Date.now()).toBeLessThanOrEqual(61000);
  vi.stubEnv("TTS_DAILY_LIMIT", "60");
  expect((await f.tick()).reason).toBeNull();
  expect(await f.tick()).toMatchObject({ status: "completed", reason: null });
});

it("preserves user trims changed during generation and fits only untouched shots", async () => {
  const f = await filmFixture(2);
  await f.start();
  await f.tick();
  f.doc.timeline!.shots[0].trimEnd = 0.75;
  await f.save();
  f.finishMusic();
  await f.tick();
  const run = await f.tick();
  expect(run.steps.every((s) => s.attached)).toBe(true);
  const saved = await f.stored();
  expect(saved.timeline?.shots[0].trimEnd).toBe(0.75);
  expect(saved.timeline?.shots[1].trimEnd).toBeCloseTo(115200 / 44100 + 0.35);
});

it.each(["media", "fit"] as const)(
  "rejects an oversized %s without locking a full canvas",
  async (stage) => {
    const f = await filmFixture(1, false);
    await f.start();
    const run = await f.tick();
    const receipt = run.steps[0].receipt!;
    if (!("media" in receipt) || !receipt.media) throw new Error("Missing test audio");
    const size = (doc: unknown) => Buffer.byteLength(JSON.stringify(doc));
    const growth = size(receipt.media) - size(f.doc.nodes[1].media);
    const max = 256 * 1024 - growth + (stage === "media" ? 1 : 0);
    const normalized = nodeFlowDocumentSchema.parse(f.doc);
    while (size(normalized) < max) {
      const extra = {
        ...normalized.nodes[0],
        id: `filler-${normalized.nodes.length}`,
        draft: { prompt: "", count: 1 as const },
      };
      normalized.nodes.push(extra);
      const available = max - size(normalized);
      if (available < 0) throw new Error("Padding overflow");
      extra.draft.prompt = "x".repeat(Math.min(11000, available));
    }
    expect(nodeFlowDocumentSchema.safeParse(normalized).success).toBe(true);
    const candidate = structuredClone(normalized);
    candidate.nodes[1].media = receipt.media;
    expect(nodeFlowDocumentSchema.safeParse(candidate).success).toBe(stage === "fit");
    await db.update(projects).set({ canvasData: normalized }).where(eq(projects.id, f.projectId));
    const finished = await f.tick();
    expect(finished.steps[0].attached).toBe(false);
    expect(finished.projectedRevision).toBeNull();
    expect((await f.stored()).nodes[1].media?.id).toBe("previous");
  },
);
