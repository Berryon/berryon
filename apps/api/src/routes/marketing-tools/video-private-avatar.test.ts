import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { generationTasks, mediaUploads, user } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestUser } from "../../test/setup";

const auth = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => (auth.userId ? { user: { id: auth.userId } } : null)),
  isMockSessionEnabled: () => false,
}));

const privateAvatar = vi.hoisted(() => ({
  configured: vi.fn(() => true),
  review: vi.fn(),
}));
vi.mock("../../lib/apimart-private-avatar", () => ({
  isApimartPrivateAvatarConfigured: privateAvatar.configured,
  reviewPrivateAvatar: privateAvatar.review,
}));

import marketingToolsRoute from ".";

function createTestApp() {
  const services = createMockServices();
  const app = new Hono();
  app.use(
    "*",
    servicesMiddleware({ aiService: services.aiService, r2Service: services.r2Service }),
  );
  app.route("/marketing-tools", marketingToolsRoute);
  return { app, ...services };
}

function post(app: Hono, path: string, body: unknown, key?: string) {
  return app.request(path, {
    body: JSON.stringify(body),
    headers: {
      "Content-Type": "application/json",
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    method: "POST",
  });
}

async function createSignedInUser() {
  const created = await createTestUser({
    credits: 1000,
    dailyGrantedAt: new Date().toISOString().slice(0, 10),
  });
  auth.userId = created.id;
  return created;
}

type App = ReturnType<typeof createTestApp>;

async function createConfirmedUpload(app: Hono, r2Service: App["r2Service"], name: string) {
  const presignRes = await post(app, "/marketing-tools/upload", {
    contentType: "image/png",
    fileSize: 2048,
    filename: name,
  });
  expect(presignRes.status).toBe(200);
  const presign = (await presignRes.json()) as { data: { key: string } };
  const bytes = await sharp({
    create: { background: "red", channels: 3, height: 8, width: 16 },
  })
    .png()
    .toBuffer();
  const [receipt] = await getDb()
    .select()
    .from(mediaUploads)
    .where(eq(mediaUploads.r2Key, presign.data.key));
  r2Service.setObject(receipt!.stagingKey, bytes);
  const confirmRes = await post(app, "/marketing-tools/upload/confirm", {
    contentType: "image/png",
    fileSize: 2048,
    filename: name,
    key: presign.data.key,
  });
  expect(confirmRes.status).toBe(200);
  const confirm = (await confirmRes.json()) as { data: { cdnUrl: string } };
  return confirm.data.cdnUrl;
}

async function createTwoUploads(app: App) {
  return Promise.all([
    createConfirmedUpload(app.app, app.r2Service, "one.png"),
    createConfirmedUpload(app.app, app.r2Service, "two.png"),
  ]);
}

function privateAvatarBody(referenceImages: string[], toolSlug = "hotel-lobby-ai") {
  return {
    aspectRatio: "9:16",
    consent: true,
    duration: 4,
    generateAudio: false,
    model: "seedance-2.0",
    prompt: "Two people step into an orange photo booth.",
    referenceImages,
    resolution: "480p",
    toolSlug,
  };
}

async function readUserCredits(userId: string) {
  const [row] = await getDb().select().from(user).where(eq(user.id, userId));
  return row?.credits;
}

async function readTasks(userId: string) {
  return getDb().select().from(generationTasks).where(eq(generationTasks.userId, userId));
}

describe("marketing private-avatar video route", () => {
  beforeEach(() => {
    privateAvatar.configured.mockReturnValue(true);
    privateAvatar.review.mockReset();
  });

  it("reviews owned photos and mints a generation task with server-only asset refs", async () => {
    const created = await createSignedInUser();
    const app = createTestApp();
    const references = await createTwoUploads(app);
    privateAvatar.review.mockResolvedValue({
      assetUrls: ["asset://asset-a", "asset://asset-b"],
      kind: "approved",
      reviewMs: 7_000,
      taskId: "review-task-1",
    });

    const idempotencyKey = randomUUID();
    const submittedSlug = "ai-christmas-video";
    const response = await post(
      app.app,
      "/marketing-tools/video/private-avatar",
      privateAvatarBody(references, submittedSlug),
      idempotencyKey,
    );

    expect(response.status).toBe(201);
    const json = (await response.json()) as {
      data: { task: { id: string; status: string; type: string; source: string } };
    };
    expect(json.data.task).toMatchObject({
      source: "marketing_tool",
      status: "queued",
      type: "video_generate",
    });
    expect(privateAvatar.review).toHaveBeenCalledWith({
      imageUrls: references,
      userId: created.id,
    });

    const [stored] = await readTasks(created.id);
    expect(stored?.requestPayload).toMatchObject({
      // The page's own slug is attributed, never a hardcoded one.
      metadata: { marketingTool: { toolSlug: submittedSlug } },
      payload: {
        generateAudio: false,
        referenceAssets: ["asset://asset-a", "asset://asset-b"],
        videoInputMode: "reference",
      },
    });
    expect(stored?.providerModel).toBe("seedance-2.0");
    expect(stored?.creditsReserved).toBeGreaterThan(0);

    // The Idempotency-Key replays the post-approval generation submit, not a second charge.
    const replay = await post(
      app.app,
      "/marketing-tools/video/private-avatar",
      privateAvatarBody(references, submittedSlug),
      idempotencyKey,
    );
    expect(replay.status).toBe(201);
    expect(((await replay.json()) as { data: { task: { id: string } } }).data.task.id).toBe(
      json.data.task.id,
    );
    expect(await readTasks(created.id)).toHaveLength(1);
  });

  it("rejects a missing or invalid toolSlug before review and task submission", async () => {
    const created = await createSignedInUser();
    const app = createTestApp();
    const references = await createTwoUploads(app);
    const creditsBefore = await readUserCredits(created.id);

    for (const patch of [
      { toolSlug: undefined },
      { toolSlug: "" },
      { toolSlug: "   " },
      { toolSlug: "Hotel Lobby AI" },
      { toolSlug: "hotel_lobby_ai" },
      { toolSlug: "hotel--lobby" },
      { toolSlug: "x".repeat(101) },
    ]) {
      const response = await post(app.app, "/marketing-tools/video/private-avatar", {
        ...privateAvatarBody(references),
        ...patch,
      });
      expect(response.status).toBe(400);
    }

    expect(privateAvatar.review).not.toHaveBeenCalled();
    expect(await readTasks(created.id)).toHaveLength(0);
    expect(await readUserCredits(created.id)).toBe(creditsBefore);
  });

  it("returns 422 for a refused review without creating a task or charging credits", async () => {
    const created = await createSignedInUser();
    const app = createTestApp();
    const references = await createTwoUploads(app);
    privateAvatar.review.mockResolvedValue({
      kind: "refused",
      reviewMs: 6_500,
      taskId: "review-task-2",
    });
    const creditsBefore = await readUserCredits(created.id);

    const response = await post(
      app.app,
      "/marketing-tools/video/private-avatar",
      privateAvatarBody(references),
    );

    expect(response.status).toBe(422);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      "PRIVATE_AVATAR_REVIEW_REFUSED",
    );
    expect(await readTasks(created.id)).toHaveLength(0);
    expect(await readUserCredits(created.id)).toBe(creditsBefore);
  });

  it("returns retryable 503 when the review is still processing past the deadline", async () => {
    const created = await createSignedInUser();
    const app = createTestApp();
    const references = await createTwoUploads(app);
    privateAvatar.review.mockResolvedValue({
      kind: "timeout",
      reviewMs: 90_000,
      taskId: "review-task-3",
    });
    const creditsBefore = await readUserCredits(created.id);

    const response = await post(
      app.app,
      "/marketing-tools/video/private-avatar",
      privateAvatarBody(references),
    );

    expect(response.status).toBe(503);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      "PRIVATE_AVATAR_REVIEW_TIMEOUT",
    );
    expect(await readTasks(created.id)).toHaveLength(0);
    expect(await readUserCredits(created.id)).toBe(creditsBefore);
  });

  it("returns retryable 502 when the review provider fails", async () => {
    const created = await createSignedInUser();
    const app = createTestApp();
    const references = await createTwoUploads(app);
    privateAvatar.review.mockRejectedValue(new Error("provider unavailable"));

    const response = await post(
      app.app,
      "/marketing-tools/video/private-avatar",
      privateAvatarBody(references),
    );

    expect(response.status).toBe(502);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      "PRIVATE_AVATAR_PROVIDER_ERROR",
    );
    expect(await readTasks(created.id)).toHaveLength(0);
  });

  it("rejects unauthenticated, unconfigured, invalid-consent, and unowned-upload requests", async () => {
    const created = await createSignedInUser();
    const app = createTestApp();
    const references = await createTwoUploads(app);

    auth.userId = null;
    expect(
      (await post(app.app, "/marketing-tools/video/private-avatar", privateAvatarBody(references)))
        .status,
    ).toBe(401);

    auth.userId = created.id;
    privateAvatar.configured.mockReturnValue(false);
    expect(
      (await post(app.app, "/marketing-tools/video/private-avatar", privateAvatarBody(references)))
        .status,
    ).toBe(503);
    privateAvatar.configured.mockReturnValue(true);

    expect(
      (
        await post(app.app, "/marketing-tools/video/private-avatar", {
          ...privateAvatarBody(references),
          consent: false,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await post(app.app, "/marketing-tools/video/private-avatar", {
          ...privateAvatarBody(references.slice(0, 1)),
          referenceImages: [references[0], references[1], references[0]],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await post(app.app, "/marketing-tools/video/private-avatar", {
          ...privateAvatarBody(references),
          model: "seedance-2.5",
        })
      ).status,
    ).toBe(400);

    const foreignUpload = `https://img.berryon.ai/users/other-user/marketing-tools/uploads/${randomUUID()}.png`;
    expect(
      (
        await post(
          app.app,
          "/marketing-tools/video/private-avatar",
          privateAvatarBody([references[0], foreignUpload]),
        )
      ).status,
    ).toBe(400);
    expect(privateAvatar.review).not.toHaveBeenCalled();
  });
});
