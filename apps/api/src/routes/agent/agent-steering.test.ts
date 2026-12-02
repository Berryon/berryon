import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { agentEvents, agentMessages, agentRunInputs, agentRuns } from "../../db/schema";
import { agentChatRateLimit } from "../../lib/agent-chat-rate-limit";
import { createTestProject, createTestUser } from "../../test/setup";
import { failAgentRun, finalizeAgentRun, startAgentRun } from "./agent-run-persistence";
import { createAgentSteeringController } from "./agent-steering-controller";
import { acceptAgentSteering, listAgentSteering } from "./agent-steering-persistence";
import { loadAgentSkillVersion } from "./skill-history";
import { getProductSkillDefinition } from "./skill-registry";
import steerRoute from "./steer";

const mocks = vi.hoisted(() => ({ session: vi.fn(), media: vi.fn(), moodboard: vi.fn() }));
vi.mock("../../lib/mock-session", () => ({ getSessionOrMock: mocks.session }));
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: mocks.media,
}));
vi.mock("../../lib/moodboard-context", () => ({ loadMoodboardContext: mocks.moodboard }));

const canvasContext = {
  shapes: [],
  selectedShapeIds: [],
  viewportBounds: { x: 0, y: 0, w: 100, h: 100 },
};
let scope: { runId: string; projectId: string; userId: string };
function input(text = "Make it blue", clientSubmissionId = randomUUID()) {
  return {
    ...scope,
    clientSubmissionId,
    content: [{ type: "text" as const, content: text }],
    persistedContent: [{ type: "text" as const, content: text }],
    message: text,
    referenceImages: [],
    canvasContext,
  };
}
function request(path: string, body: unknown) {
  return new Hono().route("/steer", steerRoute).request(`/steer/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(async () => {
  const user = await createTestUser();
  const project = await createTestProject(user.id);
  const run = await startAgentRun({
    projectId: project.id,
    userId: user.id,
    model: "steering-test",
    selectedSkillId: null,
    userMessage: { text: "Start", content: [{ type: "text", content: "Start" }] },
  });
  scope = { runId: run.runId, projectId: project.id, userId: user.id };
  mocks.session.mockResolvedValue({ user: { id: user.id } });
  mocks.media.mockReset().mockResolvedValue(undefined);
  mocks.moodboard.mockReset().mockResolvedValue(null);
});

describe("durable same-run steering", () => {
  it("opens explicitly, deduplicates concurrent acceptance, and keeps pending out of history", async () => {
    const value = input();
    await expect(acceptAgentSteering(value)).rejects.toMatchObject({ reason: "closed" });
    await createAgentSteeringController(scope).open();
    await getDb().execute(sql`insert into agent_runs (user_id, project_id)
      select ${scope.userId}, ${scope.projectId} from generate_series(1,28)`);
    const results = await Promise.all([acceptAgentSteering(value), acceptAgentSteering(value)]);
    expect(results.map((result) => result.duplicate).sort()).toEqual([false, true]);
    expect(await agentChatRateLimit(scope.userId)).not.toBeNull();
    const denied = await request("submit", input("another steer"));
    expect(denied.status).toBe(429);
    expect(await denied.json()).toMatchObject({ error: { code: "RATE_LIMITED" } });
    expect(new Set(results.map((result) => result.input.id)).size).toBe(1);
    expect(
      await getDb()
        .select()
        .from(agentMessages)
        .where(eq(agentMessages.projectId, scope.projectId)),
    ).toHaveLength(1);
    expect((await listAgentSteering(scope)).inputs).toHaveLength(1);
  });

  it("takes FIFO read-only and applies once with exact content and durable events", async () => {
    const controller = createAgentSteeringController(scope);
    await controller.open();
    const first = await acceptAgentSteering(input("First"));
    const second = await acceptAgentSteering(input("Second"));
    const pending = await controller.takePending();
    expect(pending.map((row) => row.id)).toEqual([first.input.id, second.input.id]);
    expect((await controller.takePending()).map((row) => row.id)).toEqual(
      pending.map((row) => row.id),
    );
    expect(await controller.closeOrDrain()).toBe(true);
    const applied = await controller.markApplied(
      pending.map((row) => row.id),
      2,
    );
    expect(
      await controller.markApplied(
        pending.map((row) => row.id),
        3,
      ),
    ).toEqual(applied);
    expect(applied[0]).toMatchObject({
      inputId: first.input.id,
      stepIndex: 2,
      content: [{ type: "text", content: "First" }],
    });
    expect(Date.parse(applied[1]!.createdAt)).toBeGreaterThan(Date.parse(applied[0]!.createdAt));
    expect(
      await getDb()
        .select()
        .from(agentEvents)
        .where(and(eq(agentEvents.runId, scope.runId), eq(agentEvents.type, "steering_applied"))),
    ).toHaveLength(2);
    expect(await controller.closeOrDrain()).toBe(false);
    await expect(acceptAgentSteering(input())).rejects.toMatchObject({ reason: "closed" });
  });

  it("caps pending at three and lifetime inputs at twenty", async () => {
    const controller = createAgentSteeringController(scope);
    await controller.open();
    for (let index = 0; index < 3; index++) await acceptAgentSteering(input());
    await expect(acceptAgentSteering(input())).rejects.toMatchObject({ reason: "limit" });
    await controller.markApplied(
      (await controller.takePending()).map((row) => row.id),
      0,
    );
    for (let index = 3; index < 20; index++) {
      const accepted = await acceptAgentSteering(input());
      await controller.markApplied([accepted.input.id], index);
    }
    await expect(acceptAgentSteering(input())).rejects.toMatchObject({ reason: "limit" });
    expect((await listAgentSteering(scope)).inputs).toHaveLength(20);
  });

  it("serializes acceptance against closing without stranding an acknowledged input", async () => {
    const controller = createAgentSteeringController(scope);
    await controller.open();
    const [accepted, closed] = await Promise.allSettled([
      acceptAgentSteering(input()),
      controller.closeOrDrain(),
    ]);
    expect(closed.status).toBe("fulfilled");
    const state = await listAgentSteering(scope);
    if (accepted.status === "fulfilled") {
      expect(closed).toMatchObject({ value: true });
      expect(state.acceptsSteering).toBe(true);
      expect(state.inputs).toHaveLength(1);
    } else {
      expect(accepted.reason).toMatchObject({ reason: "closed" });
      expect(closed).toMatchObject({ value: false });
      expect(state.inputs).toHaveLength(0);
    }
  });

  it("preserves pending on cancellation and deduplicates even after the window closes", async () => {
    const controller = createAgentSteeringController(scope);
    await controller.open();
    const value = input();
    const receipt = await acceptAgentSteering(value);
    await finalizeAgentRun({ ...scope, status: "cancelled", assistantSegments: [] });
    const state = await listAgentSteering(scope);
    expect(state).toMatchObject({
      status: "cancelled",
      acceptsSteering: false,
      inputs: [{ id: receipt.input.id, status: "accepted", userMessageId: null }],
    });
    expect(await acceptAgentSteering(value)).toEqual({ input: receipt.input, duplicate: true });
    await expect(controller.markApplied([receipt.input.id], 0)).rejects.toMatchObject({
      reason: "closed",
    });
    expect(await controller.takePending()).toEqual([]);
  });

  it("serializes terminal finalizers and ignores later failure writes", async () => {
    await createAgentSteeringController(scope).open();
    const result = await Promise.all(
      [1, 2].map(() =>
        finalizeAgentRun({
          ...scope,
          status: "completed",
          assistantSegments: [{ type: "text", content: "Done" }],
        }),
      ),
    );
    expect(result.map((entry) => entry.status).sort()).toEqual(["already_finalized", "finalized"]);
    expect(await failAgentRun({ ...scope, message: "Late error" })).toEqual({
      status: "already_finalized",
    });
    expect(
      await getDb()
        .select()
        .from(agentMessages)
        .where(
          and(eq(agentMessages.projectId, scope.projectId), eq(agentMessages.role, "assistant")),
        ),
    ).toHaveLength(1);
    expect((await listAgentSteering(scope)).status).toBe("completed");
    expect(
      await getDb()
        .select()
        .from(agentEvents)
        .where(and(eq(agentEvents.runId, scope.runId), eq(agentEvents.type, "error"))),
    ).toHaveLength(0);
  });

  it("shares the submission id namespace with chat in both directions", async () => {
    const controller = createAgentSteeringController(scope);
    await controller.open();
    const value = input();
    await acceptAgentSteering(value);
    const chat = {
      projectId: scope.projectId,
      userId: scope.userId,
      model: "steering-test",
      selectedSkillId: null,
      clientSubmissionId: value.clientSubmissionId,
      userMessage: { text: "Duplicate", content: value.content },
    };
    expect(await startAgentRun(chat)).toMatchObject({ runId: scope.runId, duplicate: true });
    const chatId = randomUUID();
    await startAgentRun({ ...chat, clientSubmissionId: chatId });
    await expect(acceptAgentSteering(input("Duplicate", chatId))).rejects.toMatchObject({
      reason: "submission_conflict",
    });
    expect(
      await getDb().select().from(agentRuns).where(eq(agentRuns.projectId, scope.projectId)),
    ).toHaveLength(2);
  });

  it("rejects foreign ownership and safely closes deleted runs", async () => {
    const other = await createTestUser();
    await expect(listAgentSteering({ ...scope, userId: other.id })).rejects.toMatchObject({
      reason: "not_found",
    });
    await expect(acceptAgentSteering({ ...input(), userId: other.id })).rejects.toMatchObject({
      reason: "not_found",
    });
    await getDb().delete(agentRuns).where(eq(agentRuns.id, scope.runId));
    await expect(createAgentSteeringController(scope).close()).resolves.toBeUndefined();
  });

  it("restores immutable accepted Skill versions without writing message history", async () => {
    await createAgentSteeringController(scope).open();
    const skill = { ...getProductSkillDefinition("photo-to-crayon")!, version: "steered-version" };
    await acceptAgentSteering({ ...input(), skillSnapshot: skill });
    expect(
      await loadAgentSkillVersion(scope.projectId, scope.userId, skill.id, skill.version),
    ).toEqual(skill);
    expect(
      await loadAgentSkillVersion(scope.projectId, "other-user", skill.id, skill.version),
    ).toBeUndefined();
  });
});

describe("steering routes", () => {
  beforeEach(async () => {
    await createAgentSteeringController(scope).open();
  });

  it("requires authentication and strict project/run ownership", async () => {
    mocks.session.mockResolvedValueOnce(null);
    expect((await request("submit", input())).status).toBe(401);
    const other = await createTestUser();
    mocks.session.mockResolvedValue({ user: { id: other.id } });
    expect((await request("list", scope)).status).toBe(403);
    expect((await request("submit", input())).status).toBe(403);
  });

  it("rejects unauthorized resource references and leaves no receipt", async () => {
    mocks.media.mockRejectedValueOnce(new Error("Foreign resource"));
    const result = await request("submit", {
      ...input(),
      content: [
        {
          type: "references",
          items: [{ id: "ref", label: "Reference", url: "https://cdn.berryon.ai/foreign.png" }],
        },
      ],
    });
    expect(result.status).toBe(403);
    expect(mocks.media).toHaveBeenCalledWith(scope.userId, ["https://cdn.berryon.ai/foreign.png"]);
    expect(await getDb().select().from(agentRunInputs)).toHaveLength(0);
  });

  it("rejects unavailable Skills and moodboards", async () => {
    expect(
      (await request("submit", { ...input(), content: [{ type: "skill", skillId: "unknown" }] }))
        .status,
    ).toBe(400);
    expect((await request("submit", { ...input(), moodboardId: randomUUID() })).status).toBe(404);
    expect(await getDb().select().from(agentRunInputs)).toHaveLength(0);
  });

  it("returns accepted receipts and reconciles them after terminal completion", async () => {
    const value = input();
    const first = await request("submit", value);
    expect(first.status).toBe(200);
    const receipt = (await first.json()) as { data: { input: { id: string } } };
    expect(receipt.data).toMatchObject({
      duplicate: false,
      input: { status: "accepted", content: value.content },
    });
    await finalizeAgentRun({ ...scope, status: "cancelled", assistantSegments: [] });
    const duplicate = await request("submit", value);
    expect(await duplicate.json()).toMatchObject({
      data: { duplicate: true, input: { id: receipt.data.input.id } },
    });
    const list = await request("list", scope);
    expect(await list.json()).toMatchObject({
      data: {
        status: "cancelled",
        acceptsSteering: false,
        inputs: [{ id: receipt.data.input.id }],
      },
    });
  });
});
