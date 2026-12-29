import { randomUUID } from "node:crypto";
import { MAX_UPLOAD_SIZE } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { generationTasks, mediaUploads } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestUser } from "../../test/setup";

let currentSessionUserId = `marketing-tool-upload-test-user-${randomUUID()}`;

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => ({
    user: {
      id: currentSessionUserId,
      name: "Test User",
      email: `${currentSessionUserId}@example.com`,
    },
    session: {
      id: `test-session-${currentSessionUserId}`,
    },
  })),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

import { mediaCdnUrl } from "../../lib/media-url";
import marketingToolsRoute from ".";
import { getMarketingToolUploadKeyFromUrl, validateMarketingToolImageUrl } from "./upload";

function createTestApp() {
  const services = createMockServices();
  const app = new Hono();

  app.use(
    "*",
    servicesMiddleware({
      aiService: services.aiService,
      r2Service: services.r2Service,
    }),
  );
  app.route("/marketing-tools", marketingToolsRoute);

  return { app, ...services };
}

async function createSignedInUser() {
  currentSessionUserId = `marketing-tool-upload-test-user-${randomUUID()}`;
  return createTestUser({ id: currentSessionUserId, balanceMicroUsd: 10_000_000 });
}

function post(app: Hono, path: string, body: Record<string, unknown>) {
  return app.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function createQueuedMarketingTask(userId: string) {
  const db = getDb();
  const taskId = randomUUID();

  await db.insert(generationTasks).values({
    id: taskId,
    projectId: null,
    userId,
    source: "marketing_tool",
    type: "image_generate",
    status: "queued",
    priority: 0,
    requestPayload: {
      operation: "generate",
      payload: {
        prompt: "Create a comparison infographic",
        model: "gpt-image-2",
      },
    },
    provider: "fal",
    providerModel: "gpt-image-2",
    reservedMicroUsd: 50,
    reservationStatus: "reserved",
    attemptCount: 0,
  } as any);

  return taskId;
}

describe("marketing tool upload and status contracts", () => {
  it("presigns and confirms marketing tool uploads under a user-owned prefix", async () => {
    const user = await createSignedInUser();
    const { app, r2Service } = createTestApp();

    const presignRes = await post(app, "/marketing-tools/upload", {
      contentType: "image/png",
      fileSize: 2048,
      filename: "source.png",
    });

    expect(presignRes.status).toBe(200);
    const presignJson: any = await presignRes.json();
    expect(presignJson.success).toBe(true);
    expect(presignJson.data.key).toContain(`users/${user.id}/marketing-tools/uploads/`);
    expect(presignJson.data.cdnUrl).toBe(mediaCdnUrl(presignJson.data.key));

    const bytes = await sharp({ create: { width: 16, height: 8, channels: 3, background: "red" } })
      .png()
      .toBuffer();
    const [receipt] = await getDb()
      .select()
      .from(mediaUploads)
      .where(eq(mediaUploads.r2Key, presignJson.data.key));
    r2Service.setObject(receipt!.stagingKey, bytes);

    const confirmRes = await post(app, "/marketing-tools/upload/confirm", {
      contentType: "image/png",
      fileSize: 2048,
      filename: "source.png",
      key: presignJson.data.key,
    });

    expect(confirmRes.status).toBe(200);
    const confirmJson: any = await confirmRes.json();
    expect(confirmJson.success).toBe(true);
    expect(confirmJson.data).toMatchObject({
      cdnUrl: presignJson.data.cdnUrl,
      fileSize: bytes.length,
      key: presignJson.data.key,
    });
  });

  it("rejects oversized marketing tool upload presign requests", async () => {
    await createSignedInUser();
    const { app } = createTestApp();

    const res = await post(app, "/marketing-tools/upload", {
      contentType: "image/png",
      fileSize: MAX_UPLOAD_SIZE + 1,
      filename: "too-large.png",
    });

    expect(res.status).toBe(400);
  });

  it("rejects base64 reference images for marketing generation", async () => {
    await createSignedInUser();
    const { app } = createTestApp();

    const res = await post(app, "/marketing-tools/generate", {
      toolSlug: "ai-watermark-remover",
      promptSlug: "automatic-watermark-cleanup",
      prompt: "Clean the image.",
      model: "gpt-image-2",
      aspectRatio: "1:1",
      imageSize: "1K",
      referenceImages: ["data:image/png;base64,abc123"],
    });

    expect(res.status).toBe(400);
    const json: any = await res.json();
    expect(json.success).toBe(false);
  });

  it("accepts references confirmed under the canonical or a legacy media host", async () => {
    const user = await createSignedInUser();
    const { app, r2Service } = createTestApp();

    const presignRes = await post(app, "/marketing-tools/upload", {
      contentType: "image/png",
      fileSize: 2048,
      filename: "reference.png",
    });
    const presignJson: any = await presignRes.json();
    const key = presignJson.data.key as string;

    const bytes = await sharp({ create: { width: 16, height: 8, channels: 3, background: "red" } })
      .png()
      .toBuffer();
    const [receipt] = await getDb().select().from(mediaUploads).where(eq(mediaUploads.r2Key, key));
    r2Service.setObject(receipt!.stagingKey, bytes);
    const confirmRes = await post(app, "/marketing-tools/upload/confirm", {
      contentType: "image/png",
      fileSize: 2048,
      filename: "reference.png",
      key,
    });
    expect(confirmRes.status).toBe(200);
    r2Service.setHeadSize(key, bytes.length);

    // Uploads confirmed before the canonical-host cutover keep their legacy URL; both must work.
    for (const host of [
      "cdn.berryon.ai",
      "img.berryon.ai",
      "img.berryon.art",
      "media.berryon.ai",
      "media.berryon.art",
    ]) {
      const url = `https://${host}/${key}`;
      expect(getMarketingToolUploadKeyFromUrl(url, user.id)).toBe(key);
      await expect(
        validateMarketingToolImageUrl({ r2Service, url, userId: user.id }),
      ).resolves.toBeNull();
    }

    // The host allowlist must not relax the prefix (ownership) or confirmation checks.
    expect(
      getMarketingToolUploadKeyFromUrl(
        `https://cdn.berryon.ai/users/other/marketing-tools/uploads/a.png`,
        user.id,
      ),
    ).toBeNull();
    expect(getMarketingToolUploadKeyFromUrl(`https://cdn.evil.example/${key}`, user.id)).toBeNull();
    await expect(
      validateMarketingToolImageUrl({
        r2Service,
        url: `http://cdn.berryon.ai/${key}`,
        userId: user.id,
      }),
    ).resolves.toBe("Image URL must be a Berryon marketing upload URL");
  });

  it.each([
    ["true", true],
    ["false", false],
  ])("accepts local storage URLs only with self-host %s", (selfHost, accepted) => {
    vi.stubEnv("SELF_HOST_MODE", selfHost);
    vi.stubEnv("S3_PUBLIC_URL", "http://127.0.0.1:43117/media");
    const key = "users/owner/marketing-tools/uploads/a.png";
    const read = (url: string) => getMarketingToolUploadKeyFromUrl(url, "owner");
    expect(read(`http://127.0.0.1:43117/media/${key}`)).toBe(accepted ? key : null);
    expect(read(`http://127.0.0.1:9999/media/${key}`)).toBeNull();
    expect(
      read(`http://127.0.0.1:43117/media/users/other/marketing-tools/uploads/a.png`),
    ).toBeNull();
    vi.unstubAllEnvs();
  });

  it("returns lightweight marketing status without request payload or queue metadata", async () => {
    const user = await createSignedInUser();
    const { app } = createTestApp();
    const taskId = await createQueuedMarketingTask(user.id);

    const res = await post(app, "/marketing-tools/status", {
      taskIds: [taskId],
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.tasks).toHaveLength(1);
    expect(json.data.tasks[0]).toMatchObject({
      id: taskId,
      source: "marketing_tool",
      status: "queued",
      queuePosition: null,
      etaSeconds: null,
    });
    expect(json.data.tasks[0]).not.toHaveProperty("requestPayload");
  });
});
