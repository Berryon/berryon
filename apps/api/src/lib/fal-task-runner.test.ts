import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { aiImages, generationTasks } from "../db/schema";
import { MockAIService, MockR2Service } from "../test/mocks";
import { createTestProject, createTestUser } from "../test/setup";
import { createFalTaskRunner } from "./fal-task-runner";
import type { GenerateMultipleImagesResult } from "./generation-types";

describe("fal-task-runner", () => {
  it("finalizes successful image generation through the shared services", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "running",
      priority: 0,
      requestPayload: {
        projectId: project.id,
        prompt: "hello",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
      },
      provider: "fal",
      providerModel: "nano-banana-2",
      creditsReserved: 50,
      creditsReservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    const runner = createFalTaskRunner({
      aiService: new MockAIService(),
      r2Service: new MockR2Service(),
      providerConcurrency: { fal: 1, apimart: 1 },
    });

    await expect(
      runner({
        id: taskId,
        projectId: project.id,
        userId: account.id,
        status: "running",
        type: "image_generate",
        provider: "fal",
        providerModel: "nano-banana-2",
        providerTaskId: null,
        creditsReserved: 50,
        requestPayload: {
          projectId: project.id,
          prompt: "hello",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
        attemptCount: 1,
      }),
    ).resolves.toEqual({ status: "succeeded" });

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.status).toBe("succeeded");
    expect(storedTask?.creditsReservationStatus).toBe("consumed");
  });

  it("persists the provider request id returned by the AI service", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();
    const aiService = new MockAIService();
    const providerRequestId = "fal-request-123";
    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "running",
      priority: 0,
      requestPayload: {
        projectId: project.id,
        prompt: "bind request id",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
      },
      provider: "fal",
      providerModel: "nano-banana-2",
      creditsReserved: 50,
      creditsReservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    aiService.setProviderRequestId(providerRequestId);
    const runner = createFalTaskRunner({
      aiService,
      r2Service: new MockR2Service(),
      providerConcurrency: { fal: 1, apimart: 1 },
    });

    await runner({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      status: "running",
      type: "image_generate",
      provider: "fal",
      providerModel: "nano-banana-2",
      providerTaskId: null,
      creditsReserved: 50,
      requestPayload: {
        projectId: project.id,
        prompt: "bind request id",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
      },
      attemptCount: 1,
    });

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.providerRequestId).toBe(providerRequestId);
  });

  it("surfaces retryable provider failures without finalizing the task", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();
    const aiService = new MockAIService();
    aiService.setFailure(true, "429 rate limit");

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "running",
      priority: 0,
      requestPayload: {
        projectId: project.id,
        prompt: "retry me",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
      },
      provider: "fal",
      providerModel: "nano-banana-2",
      creditsReserved: 50,
      creditsReservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    const runner = createFalTaskRunner({
      aiService,
      r2Service: new MockR2Service(),
      providerConcurrency: { fal: 1, apimart: 1 },
    });

    await expect(
      runner({
        id: taskId,
        projectId: project.id,
        userId: account.id,
        status: "running",
        type: "image_generate",
        provider: "fal",
        providerModel: "nano-banana-2",
        providerTaskId: null,
        creditsReserved: 50,
        requestPayload: {
          projectId: project.id,
          prompt: "retry me",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
        attemptCount: 1,
      }),
    ).resolves.toEqual({
      status: "retryable",
      errorCode: "PROVIDER_RETRYABLE",
      errorMessage: "429 rate limit",
      retryAfterMs: 30_000,
    });

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.status).toBe("running");
    expect(storedTask?.creditsReservationStatus).toBe("reserved");
  });

  it("calls video edit service with input duration", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();
    const aiService = new MockAIService();

    const requestPayload = {
      projectId: project.id,
      prompt: "make this cinematic",
      videoUrl: "https://img.berryon.art/source/video.mp4",
      inputDuration: 5,
      inputWidth: 1280,
      inputHeight: 720,
      referenceImages: ["https://example.com/style.png"],
      resolution: "720p" as const,
      model: "happy-horse" as const,
    };

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "video_edit",
      status: "running",
      priority: 0,
      requestPayload,
      provider: "fal",
      providerModel: "happy-horse",
      creditsReserved: 140,
      creditsReservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    const runner = createFalTaskRunner({
      aiService,
      r2Service: new MockR2Service(),
      providerConcurrency: { fal: 1, apimart: 1 },
    });

    await expect(
      runner({
        id: taskId,
        projectId: project.id,
        userId: account.id,
        status: "running",
        type: "video_edit",
        provider: "fal",
        providerModel: "happy-horse",
        providerTaskId: null,
        creditsReserved: 140,
        requestPayload,
        attemptCount: 1,
      }),
    ).resolves.toEqual({ status: "succeeded" });

    expect(aiService.getEditVideoCalls()).toEqual([requestPayload]);
  });

  it("surfaces retryable video edit provider failures without finalizing the task", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();
    const aiService = new MockAIService();
    aiService.setFailure(true, "timeout from provider");

    const requestPayload = {
      projectId: project.id,
      prompt: "make this cinematic",
      videoUrl: "https://img.berryon.art/source/video.mp4",
      inputDuration: 5,
      inputWidth: 1280,
      inputHeight: 720,
      resolution: "1080p" as const,
      model: "happy-horse" as const,
    };

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "video_edit",
      status: "running",
      priority: 0,
      requestPayload,
      provider: "fal",
      providerModel: "happy-horse",
      creditsReserved: 280,
      creditsReservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    const runner = createFalTaskRunner({
      aiService,
      r2Service: new MockR2Service(),
      providerConcurrency: { fal: 1, apimart: 1 },
    });

    await expect(
      runner({
        id: taskId,
        projectId: project.id,
        userId: account.id,
        status: "running",
        type: "video_edit",
        provider: "fal",
        providerModel: "happy-horse",
        providerTaskId: null,
        creditsReserved: 280,
        requestPayload,
        attemptCount: 1,
      }),
    ).resolves.toEqual({
      status: "retryable",
      errorCode: "PROVIDER_RETRYABLE",
      errorMessage: "timeout from provider",
      retryAfterMs: 30_000,
    });

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.status).toBe("running");
    expect(storedTask?.creditsReservationStatus).toBe("reserved");
  });

  it("links successful video edits to the source video matched by r2 URL", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();
    const sourceUrl = "https://img.berryon.art/projects/source-video.mp4";

    const [sourceVideo] = await db
      .insert(aiImages)
      .values({
        projectId: project.id,
        userId: account.id,
        source: "upload",
        mediaType: "video",
        prompt: "source",
        model: "upload",
        r2Key: "projects/source-video.mp4",
        r2Url: sourceUrl,
        width: 1280,
        height: 720,
        fileSize: 1234,
        mimeType: "video/mp4",
        duration: 5,
        creditsUsed: 0,
        status: "completed",
      })
      .returning({ id: aiImages.id });

    const requestPayload = {
      projectId: project.id,
      prompt: "make this cinematic",
      videoUrl: sourceUrl,
      inputDuration: 5,
      inputWidth: 1280,
      inputHeight: 720,
      resolution: "720p" as const,
      model: "happy-horse" as const,
    };

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "video_edit",
      status: "running",
      priority: 0,
      requestPayload,
      provider: "fal",
      providerModel: "happy-horse",
      creditsReserved: 140,
      creditsReservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    const runner = createFalTaskRunner({
      aiService: new MockAIService(),
      r2Service: new MockR2Service(),
      providerConcurrency: { fal: 1, apimart: 1 },
    });

    await expect(
      runner({
        id: taskId,
        projectId: project.id,
        userId: account.id,
        status: "running",
        type: "video_edit",
        provider: "fal",
        providerModel: "happy-horse",
        providerTaskId: null,
        creditsReserved: 140,
        requestPayload,
        attemptCount: 1,
      }),
    ).resolves.toEqual({ status: "succeeded" });

    const editedVideo = await db.query.aiImages.findFirst({
      where: eq(aiImages.sourceVideoId, sourceVideo.id),
    });
    expect(editedVideo?.mediaType).toBe("video");
    expect(editedVideo?.sourceVideoId).toBe(sourceVideo.id);
    expect(editedVideo?.resolution).toBe("720p");
  });

  it("cleans up uploaded assets when success finalization loses the task claim", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();
    const r2Service = new MockR2Service();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "running",
      priority: 0,
      requestPayload: {
        projectId: project.id,
        prompt: "persist me",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
      },
      provider: "fal",
      providerModel: "nano-banana-2",
      creditsReserved: 50,
      creditsReservationStatus: "reserved",
      attemptCount: 2,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    const runner = createFalTaskRunner({
      aiService: new MockAIService(),
      r2Service,
      providerConcurrency: { fal: 1, apimart: 1 },
    });

    await expect(
      runner({
        id: taskId,
        projectId: project.id,
        userId: account.id,
        status: "running",
        type: "image_generate",
        provider: "fal",
        providerModel: "nano-banana-2",
        providerTaskId: null,
        creditsReserved: 50,
        requestPayload: {
          projectId: project.id,
          prompt: "persist me",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
        attemptCount: 1,
      }),
    ).rejects.toThrow("claim was lost");

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.status).toBe("running");
    expect(storedTask?.creditsReservationStatus).toBe("reserved");
    expect(r2Service.getDeleteCalls()).toHaveLength(1);
  });
});

// The shared mock returns placeholder bytes that no image decoder accepts, which the gate correctly
// treats as "cannot prove clean" and lets through. This subclass returns a real JPEG so the gate's
// blocking path is exercised end to end.
class RealImageAIService extends MockAIService {
  override async generateImages(): Promise<GenerateMultipleImagesResult> {
    const imageData = await sharp({
      create: { width: 512, height: 512, channels: 3, background: { r: 90, g: 120, b: 160 } },
    })
      .jpeg()
      .toBuffer();
    return {
      images: [{ imageData, width: 512, height: 512, mimeType: "image/jpeg", durationMs: 1000 }],
      totalDurationMs: 1000,
    };
  }
}

describe("fal-task-runner output moderation gate", () => {
  it("fails and refunds a blocked result without ever uploading it", async () => {
    process.env.APIMART_API_KEY = "test-key";
    process.env.GENERATION_PROMPT_MODERATION_IN_TEST = "1";
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ results: [{ flagged: true, categories: { sexual: true } }] }),
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      const db = getDb();
      const account = await createTestUser({ credits: 450 });
      const project = await createTestProject(account.id);
      const taskId = randomUUID();
      await db.insert(generationTasks).values({
        id: taskId,
        projectId: project.id,
        userId: account.id,
        type: "image_generate",
        status: "running",
        priority: 0,
        requestPayload: {
          projectId: project.id,
          prompt: "a shrubbery",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 50,
        creditsReservationStatus: "reserved",
        attemptCount: 1,
        startedAt: new Date("2026-03-22T00:00:00.000Z"),
        heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
      });

      const r2Service = new MockR2Service();
      const uploadSpy = vi.spyOn(r2Service, "upload");
      const runner = createFalTaskRunner({
        aiService: new RealImageAIService(),
        r2Service,
        providerConcurrency: { fal: 1, apimart: 1 },
      });

      const result = await runner({
        id: taskId,
        projectId: project.id,
        userId: account.id,
        status: "running",
        type: "image_generate",
        provider: "fal",
        providerModel: "nano-banana-2",
        providerTaskId: null,
        creditsReserved: 50,
        requestPayload: {
          projectId: project.id,
          prompt: "a shrubbery",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
        attemptCount: 1,
      });

      expect(result).toMatchObject({
        status: "failed",
        errorCode: "GENERATION_OUTPUT_BLOCKED",
      });
      // Withheld by never storing: no object was written and nothing was uploaded then deleted.
      expect(uploadSpy).not.toHaveBeenCalled();
      const stored = await db.query.generationTasks.findFirst({
        where: eq(generationTasks.id, taskId),
      });
      expect(stored?.status).toBe("failed");
      expect(stored?.errorCode).toBe("GENERATION_OUTPUT_BLOCKED");
      expect(stored?.creditsReservationStatus).toBe("refunded");
      const charged = await db.select().from(aiImages).where(eq(aiImages.userId, account.id));
      expect(charged).toHaveLength(0);
    } finally {
      delete process.env.GENERATION_PROMPT_MODERATION_IN_TEST;
      vi.unstubAllGlobals();
    }
  });
});
