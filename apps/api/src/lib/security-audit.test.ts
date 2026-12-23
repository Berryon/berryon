import { randomUUID } from "node:crypto";
import { securityEventListInputSchema } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, expect, it, vi } from "vitest";
import { auth } from "../auth";
import { db, getDb } from "../db";
import { rewardEvents, securityEvents } from "../db/schema";
import { requestLogging } from "../middleware/request-logging";
import adminSecurityEventsRoute, { listSecurityEvents } from "../routes/admin-security-events";
import { createTestUser } from "../test/setup";
import { submitGenerationTask } from "./generation-task-service";
import { appLogger } from "./logger";
import { identifyRequest, requestContext } from "./request-context";
import { err } from "./response";
import { hashRewardIdentifier } from "./reward-event-service";
import { cleanupSecurityEvents, recordSecurityEvent } from "./security-audit";
import {
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "./security-policy-registry";

afterEach(() => {
  resetSecurityPolicyProvider();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it.each(["/api/ai-images/generate", "/api/admin/showcase/submit"])(
  "isolates concurrent requests without prompts or credentials (%s)",
  async (path) => {
    vi.stubEnv("AUDIT_TRUST_PROXY_HEADERS", "false");
    const app = new Hono().use("*", requestLogging()).post(path, async (c) => {
      const id = c.req.header("test-user") ?? "";
      identifyRequest(id, `session-${id}`);
      await new Promise((resolve) => setTimeout(resolve, id === "one" ? 10 : 1));
      return err(c, 403, "Not allowed", "GENERATION_CONTENT_BLOCKED");
    });
    const responses = await Promise.all(
      ["one", "two"].map((id) =>
        app.request(path, {
          method: "POST",
          headers: {
            "test-user": id,
            "x-request-id": "forged",
            "cf-connecting-ip": "203.0.113.8",
            "user-agent": `browser-${id}`,
            cookie: "secret-cookie",
            authorization: "Bearer secret-token",
          },
          body: JSON.stringify({ prompt: "private-prompt" }),
        }),
      ),
    );
    const events = await db.select().from(securityEvents);
    expect(events).toHaveLength(2);
    for (const event of events) {
      expect(event.userAgent).toBe(`browser-${event.userId}`);
      expect(event.sessionHash).toMatch(/^[a-f0-9]{64}$/);
      expect(event).toMatchObject({
        outcome: "rejected",
        reason: "GENERATION_CONTENT_BLOCKED",
        taskId: null,
        ip: "203.0.113.8",
        ipTrusted: false,
      });
      expect(event.requestId).not.toBe("forged");
      expect(responses.some((r) => r.headers.get("x-request-id") === event.requestId)).toBe(true);
    }
    expect(JSON.stringify(events)).not.toMatch(
      /secret-cookie|secret-token|private-prompt|session-one/,
    );
    expect(requestContext.getStore()).toBeUndefined();
  },
);

it("records denied Agent submissions at the shared service even outside HTTP", async () => {
  registerSecurityPolicyProvider({
    contentModeration: {
      classifyPromptBlock: (request) =>
        typeof request === "object" &&
        request !== null &&
        "prompt" in request &&
        request.prompt === "naked"
          ? "lexical"
          : null,
    },
  });
  const user = await createTestUser();
  await expect(
    submitGenerationTask({
      type: "image_generate",
      userId: user.id,
      projectId: null,
      source: "agent",
      aiService: {} as never,
      request: {
        model: "seedream-5-pro",
        prompt: "naked",
        aspectRatio: "1:1",
        imageSize: "2K",
        numberOfImages: 1,
      },
    }),
  ).rejects.toMatchObject({ code: "GENERATION_CONTENT_BLOCKED" });
  const [event] = await db.select().from(securityEvents);
  expect(event).toMatchObject({
    event: "generation_rejected",
    userId: user.id,
    source: "agent",
    taskId: null,
  });
});

it("filters evidence and links rewards across accounts by IP hash and device hash", async () => {
  const user = await createTestUser({ email: "investigate@example.com" });
  const other = await createTestUser();
  const deviceSibling = await createTestUser();
  const hash = hashRewardIdentifier("203.0.113.9");
  const deviceHash = hashRewardIdentifier("device-corr-1");
  // This tests matching, not database/application clock precision at the upper bound.
  const createdAt = new Date(Date.now() - 60_000);
  await db.insert(securityEvents).values([
    {
      createdAt,
      event: "generation_admitted",
      outcome: "allowed",
      userId: user.id,
      ipHash: hash,
      deviceHash,
      country: "US",
      asn: 64512,
      hostingOrVpnAsn: true,
      requestId: randomUUID(),
    },
    { createdAt, event: "agent_chat_admission", outcome: "allowed", userId: user.id },
    { createdAt, event: "generation_rejected", outcome: "rejected", userId: other.id },
  ]);
  await db.insert(rewardEvents).values([
    {
      createdAt,
      userId: other.id,
      type: "signup_bonus",
      status: "granted",
      amount: 200,
      ipHash: hash,
    },
    {
      createdAt,
      userId: deviceSibling.id,
      type: "signup_bonus",
      status: "blocked",
      reason: "device_already_rewarded",
      amount: 0,
      ipHash: hashRewardIdentifier("198.51.100.55"),
      deviceHash,
    },
  ]);
  const result = await listSecurityEvents(
    securityEventListInputSchema.parse({ search: user.email }),
  );
  expect(result.events).toHaveLength(1);
  expect(result.events[0]).toMatchObject({
    deviceHash,
    country: "US",
    asn: 64512,
    hostingOrVpnAsn: true,
  });
  expect(result.pagination.total).toBe(1);
  expect(result.rewards.map((reward) => reward.userId).sort()).toEqual(
    [other.id, deviceSibling.id].sort(),
  );
  expect(
    (await listSecurityEvents(securityEventListInputSchema.parse({ search: deviceHash }))).events,
  ).toHaveLength(1);
  expect(
    (await listSecurityEvents(securityEventListInputSchema.parse({ search: "203.0.113.9" })))
      .events,
  ).toHaveLength(1);
  expect(
    (await listSecurityEvents(securityEventListInputSchema.parse({ search: "%" }))).events,
  ).toHaveLength(0);
  expect(
    (await listSecurityEvents(securityEventListInputSchema.parse({ outcome: "rejected" }))).events,
  ).toHaveLength(1);
});

it("retains recent events and deletes events older than 30 days", async () => {
  const [old] = await db
    .insert(securityEvents)
    .values({ event: "old", outcome: "allowed", createdAt: new Date(Date.now() - 31 * 86400000) })
    .returning();
  await recordSecurityEvent({ event: "new", outcome: "allowed" });
  await cleanupSecurityEvents();
  expect(await db.select().from(securityEvents).where(eq(securityEvents.id, old.id))).toHaveLength(
    0,
  );
  expect(await db.select().from(securityEvents)).toHaveLength(1);
});

it("alerts on persistence failure without turning an accepted generation into a failed request", async () => {
  vi.spyOn(getDb(), "insert").mockImplementationOnce(() => {
    throw new Error("db unavailable");
  });
  const alert = vi.spyOn(appLogger, "error");
  await expect(
    recordSecurityEvent({ event: "generation_admitted", outcome: "allowed", taskId: randomUUID() }),
  ).resolves.toBeUndefined();
  expect(alert).toHaveBeenCalledWith(
    expect.objectContaining({ event: "security_audit_write_failed" }),
    expect.any(String),
  );
});

it("requires an administrator and validates investigation filters", async () => {
  vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  const session = vi.spyOn(auth.api, "getSession").mockResolvedValue(null);
  const app = new Hono().route("/audit", adminSecurityEventsRoute);
  const post = (body: unknown = {}) =>
    app.request("/audit/list", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  expect((await post()).status).toBe(401);
  session.mockResolvedValue({
    user: { id: "member", email: "member@example.com" },
    session: { id: "s" },
  } as never);
  expect((await post()).status).toBe(403);
  session.mockResolvedValue({
    user: { id: "admin", email: "admin@example.com" },
    session: { id: "s" },
  } as never);
  expect((await post({ limit: 1000 })).status).toBe(400);
  expect((await post({ from: "2026-09-02T00:00:00Z", to: "2026-09-01T00:00:00Z" })).status).toBe(
    400,
  );
  expect((await post()).status).toBe(200);
});
