import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { publishRealtimeEvent } from "../../lib/realtime-bus";
import eventsRoute from "./events";

const sessionState = vi.hoisted(() => ({ userId: "" as string | null }));

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: async () =>
    sessionState.userId ? { user: { id: sessionState.userId }, session: { id: "s1" } } : null,
}));

function createApp() {
  return new Hono().route("/api/generation-tasks/events", eventsRoute);
}

describe("GET /api/generation-tasks/events", () => {
  beforeEach(() => {
    sessionState.userId = randomUUID();
  });

  it("rejects unauthenticated callers with 401", async () => {
    sessionState.userId = null;
    const res = await createApp().request("/api/generation-tasks/events");
    expect(res.status).toBe(401);
  });

  it("delivers generation_task_user events only to the matching authenticated user", async () => {
    const userA = randomUUID();
    const userB = randomUUID();
    sessionState.userId = userA;

    const controller = new AbortController();
    const res = await createApp().request("/api/generation-tasks/events", {
      signal: controller.signal,
    });
    expect(res.status).toBe(200);
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();

    const first = decoder.decode((await reader.read()).value);
    expect(first).toContain("event: connected");
    expect(first).toContain(userA);

    publishRealtimeEvent({
      kind: "generation_task_user",
      userId: userB,
      taskId: "task-other",
      status: "succeeded",
    });
    publishRealtimeEvent({
      kind: "generation_task_user",
      userId: userA,
      taskId: "task-mine",
      status: "succeeded",
    });

    const next = decoder.decode((await reader.read()).value);
    expect(next).toContain("event: generation_task_user");
    expect(next).toContain("task-mine");
    expect(next).not.toContain("task-other");

    controller.abort();
    await reader.cancel().catch(() => undefined);
  });
});
