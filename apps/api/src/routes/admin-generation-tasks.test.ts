import { randomUUID } from "node:crypto";
import {
  type AdminGenerationTaskDetail,
  type AdminGenerationTaskListResponse,
  adminGenerationTaskDetailSchema,
  adminGenerationTaskListResponseSchema,
} from "@repo/shared";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import {
  session as authSession,
  blockedIps,
  generationAttempts,
  generationTasks,
  securityEvents,
} from "../db/schema";
import { resetBlockedIpsCache } from "../middleware/ip-block";
import { createTestProject, createTestUser } from "../test/setup";
import adminRoute from "./admin";

const sessionState = vi.hoisted(() => ({
  current: null as null | { id: string; email: string; name: string },
}));

vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => {
    const current = sessionState.current;
    if (!current) return null;
    return { user: current, session: { id: `session-${current.id}` } };
  }),
  isMockSessionEnabled: vi.fn(() => false),
}));

const app = new Hono().route("/api/admin", adminRoute);

function post(path: string, body: unknown) {
  return app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function setAdmin() {
  sessionState.current = { id: "admin-1", email: "admin@example.com", name: "Admin" };
}

async function readData<T>(response: Response): Promise<T> {
  const body = (await response.json()) as { success: boolean; data?: T };
  expect(body.success).toBe(true);
  if (!body.data) throw new Error("Expected successful response data");
  return body.data;
}

async function seedTask(input: {
  userId: string;
  projectId: string;
  providerRequestId: string;
  prompt: string;
  deletedAt?: Date;
  resultToken?: string;
}) {
  const id = randomUUID();
  const mediaId = randomUUID();
  const [task] = await getDb()
    .insert(generationTasks)
    .values({
      id,
      userId: input.userId,
      projectId: input.projectId,
      type: "image_generate",
      source: "ui",
      status: "succeeded",
      requestPayload: {
        prompt: input.prompt,
        apiKey: "payload-secret",
        imageUrl: "https://input.example/image.png?token=input-url-secret",
      } as typeof generationTasks.$inferInsert.requestPayload,
      provider: "apimart",
      providerModel: "seedream",
      providerRequestId: input.providerRequestId,
      reservedMicroUsd: 400_000,

      reservationStatus: "consumed",
      results: [
        {
          mediaId,
          url: `https://cdn.example/${mediaId}.png?token=${input.resultToken ?? "result-secret"}`,
          mediaType: "image",
          width: 1024,
          height: 1024,
        },
      ],
      deletedAt: input.deletedAt,
      startedAt: new Date("2026-08-21T01:00:01.000Z"),
      finishedAt: new Date("2026-08-21T01:00:03.000Z"),
      createdAt: new Date("2026-08-21T01:00:00.000Z"),
      updatedAt: new Date("2026-08-21T01:00:03.000Z"),
    })
    .returning();
  if (!task) throw new Error("Failed to seed task");
  return task;
}

beforeEach(() => {
  sessionState.current = null;
  process.env.ADMIN_EMAILS = "admin@example.com";
  resetBlockedIpsCache();
});

afterEach(() => {
  delete process.env.ADMIN_EMAILS;
  vi.restoreAllMocks();
});

describe("admin generation task authorization", () => {
  it("rejects unauthenticated and non-admin requests", async () => {
    const unauthenticated = await post("/api/admin/generation-tasks/list", {});
    expect(unauthenticated.status).toBe(401);

    sessionState.current = { id: "member-1", email: "member@example.com", name: "Member" };
    const forbidden = await post("/api/admin/generation-tasks/list", {});
    expect(forbidden.status).toBe(403);
  });
});

describe("POST /api/admin/generation-tasks/list", () => {
  it("rejects oversized batch lookups", async () => {
    setAdmin();
    expect((await post("/api/admin/generation-tasks/list", { search: ",\n" })).status).toBe(400);
    const response = await post("/api/admin/generation-tasks/list", {
      search: Array.from({ length: 101 }, (_, index) => `provider-${index}`).join("\n"),
    });
    expect(response.status).toBe(400);
  });

  it("batch-matches current and historical provider IDs and keeps soft-deleted tasks", async () => {
    setAdmin();
    const firstUser = await createTestUser({
      name: "First User",
      email: "first@example.com",
      planTier: "creator",
      subscriptionStatus: "active",
    });
    const secondUser = await createTestUser({ name: "Second User", email: "second@example.com" });
    const firstProject = await createTestProject(firstUser.id);
    const secondProject = await createTestProject(secondUser.id);
    await getDb()
      .insert(authSession)
      .values({
        id: `session-${firstUser.id}`,
        token: `token-${firstUser.id}`,
        userId: firstUser.id,
        ipAddress: "203.0.113.42",
        expiresAt: new Date("2026-08-22T01:00:00.000Z"),
      });
    await getDb().insert(blockedIps).values({
      ipAddress: "203.0.113.42",
      blockedBy: "admin@example.com",
    });
    const firstTask = await seedTask({
      userId: firstUser.id,
      projectId: firstProject.id,
      providerRequestId: "vendor-current-one",
      prompt: "First prompt",
      deletedAt: new Date("2026-08-21T02:00:00.000Z"),
    });
    const secondTask = await seedTask({
      userId: secondUser.id,
      projectId: secondProject.id,
      providerRequestId: "vendor-current-two",
      prompt: "Second prompt",
    });
    await getDb()
      .insert(generationAttempts)
      .values({
        taskId: secondTask.id,
        number: 1,
        submissionKey: "submission-two",
        provider: "apimart",
        providerModel: "seedream",
        providerEndpoint: "/v1/images/generations",
        inputFingerprint: "a".repeat(64),
        status: "failed",
        providerRequestId: "vendor-old-two",
        providerDeadlineAt: new Date("2026-08-21T01:05:00.000Z"),
      });

    const response = await post("/api/admin/generation-tasks/list", {
      search: "vendor-current-one\nvendor-old-two",
    });
    expect(response.status).toBe(200);
    const data = adminGenerationTaskListResponseSchema.parse(
      await readData<AdminGenerationTaskListResponse>(response),
    );

    expect(data.tasks.map((task) => task.id).sort()).toEqual([firstTask.id, secondTask.id].sort());
    expect(data.tasks.find((task) => task.id === firstTask.id)?.deletedAt).not.toBeNull();
    expect(data.tasks.find((task) => task.id === secondTask.id)?.providerRequestIds).toEqual([
      "vendor-old-two",
      "vendor-current-two",
    ]);
    expect(data.tasks.find((task) => task.id === firstTask.id)?.user).toMatchObject({
      email: "first@example.com",
      latestLoginIp: "203.0.113.42",
      latestLoginIpBlocked: true,
    });

    const ipResponse = await post("/api/admin/generation-tasks/list", {
      search: "203.0.113.42",
    });
    const ipData = adminGenerationTaskListResponseSchema.parse(
      await readData<AdminGenerationTaskListResponse>(ipResponse),
    );
    expect(ipData.tasks.map((task) => task.id)).toEqual([firstTask.id]);
  });

  it("retains request IP and device hash from security_events after the user signs out", async () => {
    setAdmin();
    const signedOutUser = await createTestUser({
      name: "Signed Out User",
      email: "signedout@example.com",
    });
    const project = await createTestProject(signedOutUser.id);
    const task = await seedTask({
      userId: signedOutUser.id,
      projectId: project.id,
      providerRequestId: "vendor-signed-out",
      prompt: "Generate after logout",
    });
    const deviceHash = "d".repeat(64);
    await getDb().insert(securityEvents).values({
      event: "generation_admitted",
      outcome: "allowed",
      userId: signedOutUser.id,
      taskId: task.id,
      ip: "198.51.100.88",
      deviceHash,
    });
    const blockRes = await post("/api/admin/ip-blocks/block", {
      ipAddress: "198.51.100.88",
    });
    expect(blockRes.status).toBe(200);

    const response = await post("/api/admin/generation-tasks/list", {
      search: "198.51.100.88",
    });
    expect(response.status).toBe(200);
    const data = adminGenerationTaskListResponseSchema.parse(
      await readData<AdminGenerationTaskListResponse>(response),
    );
    expect(data.tasks).toHaveLength(1);
    expect(data.tasks[0]).toMatchObject({
      id: task.id,
      requestIp: "198.51.100.88",
      requestIpBlocked: true,
      deviceHash,
      user: {
        email: "signedout@example.com",
        latestLoginIp: null,
        latestLoginIpBlocked: false,
      },
    });

    const deviceSearch = await post("/api/admin/generation-tasks/list", {
      search: deviceHash,
    });
    const deviceData = adminGenerationTaskListResponseSchema.parse(
      await readData<AdminGenerationTaskListResponse>(deviceSearch),
    );
    expect(deviceData.tasks.map((item) => item.id)).toEqual([task.id]);
  });
});

describe("POST /api/admin/generation-tasks/detail", () => {
  it("returns complete task evidence with sensitive values redacted", async () => {
    setAdmin();
    const owner = await createTestUser({ name: "Owner", email: "owner@example.com" });
    const project = await createTestProject(owner.id);
    const task = await seedTask({
      userId: owner.id,
      projectId: project.id,
      providerRequestId: "vendor-detail",
      prompt: "Inspect this task",
    });

    const response = await post("/api/admin/generation-tasks/detail", { taskId: task.id });
    expect(response.status).toBe(200);
    const detail = adminGenerationTaskDetailSchema.parse(
      await readData<AdminGenerationTaskDetail>(response),
    );
    const serialized = JSON.stringify(detail);

    expect(detail.task.requestPayload).toMatchObject({
      prompt: "Inspect this task",
      apiKey: "[REDACTED]",
    });
    expect(serialized).not.toMatch(/payload-secret|input-url-secret|result-secret/);
    expect(detail.task.results[0]?.url).toContain("token=[REDACTED]");
  });
});
