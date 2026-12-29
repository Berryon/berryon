import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auth } from "../auth";
import { db } from "../db";
import { generationTasks, user } from "../db/schema";
import { requestLogging } from "../middleware/request-logging";
import { cleanupDatabase, createTestUser } from "../test";
import {
  analyticsIdentityMiddleware,
  parseAnalyticsIdentity,
  reportCompletedGenerations,
} from "./generation-analytics";
import { getSessionOrMock } from "./mock-session";

const config = { measurementId: "G-TEST123", apiSecret: "test-secret" };
const identity = { clientId: "111.222", sessionId: "1766900000" };

type TaskValues = typeof generationTasks.$inferInsert;

async function insertTask(userId: string, overrides: Partial<TaskValues> = {}) {
  const [row] = await db
    .insert(generationTasks)
    .values({
      userId,
      type: "video_generate",
      source: "marketing_tool",
      status: "succeeded",
      provider: "apimart",
      providerModel: "kling-4.5",
      reservedMicroUsd: 120_000,
      finishedAt: new Date(),
      results: [],
      requestPayload: {
        operation: "generate",
        metadata: { marketingTool: { toolSlug: "kling-4-5" } },
        payload: {},
      } as unknown as TaskValues["requestPayload"],
      ...overrides,
    })
    .returning();
  return row;
}

function sender(status = 204) {
  return vi.fn<typeof fetch>(async () => new Response(null, { status }));
}

describe("parseAnalyticsIdentity", () => {
  it.each([
    ["GA1.1.111.222", "GS2.1.s1766900000$o1$g1$t1766900100", identity],
    ["GA1.2.111.222", "GS1.1.1766900000.1.0.1766900100.0.0.0", identity],
    ["GA1.1.111.222", undefined, { clientId: "111.222", sessionId: null }],
    ["forged", "GS2.1.s1766900000$o1", null],
    [undefined, undefined, null],
  ])("reads %s and %s", (client, current, expected) => {
    expect(parseAnalyticsIdentity(client, current)).toEqual(expected);
  });
});

describe("generation analytics", () => {
  beforeEach(cleanupDatabase);
  afterEach(() => vi.restoreAllMocks());

  it("reports a completed task once with its browser session", async () => {
    const owner = await createTestUser();
    await db.update(user).set({ analyticsIdentity: identity }).where(eq(user.id, owner.id));
    const finishedAt = new Date(Date.now() - 60_000);
    await insertTask(owner.id, { finishedAt });

    const send = sender();
    const results = await Promise.all([
      reportCompletedGenerations(config, send),
      reportCompletedGenerations(config, send),
    ]);
    expect(results.reduce((total, result) => total + result.sent, 0)).toBe(1);
    expect(await reportCompletedGenerations(config, send)).toEqual({ sent: 0, failed: 0 });

    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(send.mock.calls[0][1]?.body))).toEqual({
      client_id: "111.222",
      timestamp_micros: finishedAt.getTime() * 1000,
      events: [
        {
          name: "generation_completed",
          params: {
            media_type: "video_generate",
            task_source: "marketing_tool",
            provider: "apimart",
            model: "kling-4.5",
            operation: "generate",
            tool_slug: "kling-4-5",
            result_count: 0,
            reserved_micro_usd: 120_000,
            session_id: "1766900000",
            engagement_time_msec: 1,
          },
        },
      ],
    });
  });

  it("skips failed, old, composited, and unidentified tasks", async () => {
    const owner = await createTestUser();
    const unidentified = await createTestUser({ email: "unidentified@example.com" });
    await db.update(user).set({ analyticsIdentity: identity }).where(eq(user.id, owner.id));
    await insertTask(owner.id, { status: "failed" });
    await insertTask(owner.id, { finishedAt: new Date(Date.now() - 25 * 60 * 60 * 1000) });
    await insertTask(owner.id, { provider: "berryon" });
    await insertTask(unidentified.id);

    const send = sender();
    expect(await reportCompletedGenerations(config, send)).toEqual({ sent: 0, failed: 0 });
    expect(send).not.toHaveBeenCalled();
  });

  it("releases the claim when sending fails", async () => {
    const owner = await createTestUser();
    await db.update(user).set({ analyticsIdentity: identity }).where(eq(user.id, owner.id));
    await insertTask(owner.id);

    expect(await reportCompletedGenerations(config, sender(503))).toEqual({ sent: 0, failed: 1 });
    expect(await reportCompletedGenerations(config, sender())).toEqual({ sent: 1, failed: 0 });
  });

  it("follows the signed-in user's cookies, including removal, but never an impersonating admin's", async () => {
    const owner = await createTestUser();
    const signIn = (impersonatedBy: string | null) =>
      vi.spyOn(auth.api, "getSession").mockResolvedValue({
        session: { id: "session", userId: owner.id, impersonatedBy },
        user: { id: owner.id },
      } as never);
    const app = new Hono()
      .use("*", requestLogging())
      .use("*", analyticsIdentityMiddleware(config))
      .post("/api/probe", async (c) => {
        await getSessionOrMock(c);
        return c.body(null, 204);
      });
    const post = (client: string | null) =>
      app.request("/api/probe", {
        method: "POST",
        headers: client
          ? { cookie: `_ga=GA1.1.${client}; _ga_TEST123=GS2.1.s1766900000$o1` }
          : undefined,
      });
    const stored = async () =>
      (await db.select().from(user).where(eq(user.id, owner.id)))[0].analyticsIdentity;

    signIn(null);
    await post("111.222");
    expect(await stored()).toEqual(identity);

    signIn("admin");
    await post("999.999");
    await post(null);
    expect(await stored()).toEqual(identity);

    signIn(null);
    await post(null);
    expect(await stored()).toBeNull();
  });
});
