import { readGenerationExecutionSpec } from "@repo/generation-core";
import {
  MAX_ASSET_AUDIO_SIZE,
  MAX_ASSET_IMAGE_SIZE,
  MAX_BUFFERED_VIDEO_REFERENCE_SIZE,
  quoteVideoMicroUsd,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { balanceLedger, generationTasks } from "../db/schema";
import { createTestUser } from "../test/setup";
import { retryGenerationTasks, submitGenerationTask } from "./generation-task-service";
import { probeUploadedVideo } from "./internal-media/video-probe";
import { assertMediaResourceAccess } from "./media-resource-access";
import { prepareMuseAssets, readMuseAssets } from "./muse-reference-assets";
import {
  museVideoSnapshots,
  prepareMuseReferenceVideos,
  refreshMuseVideoSnapshots,
} from "./muse-reference-videos";
import { readR2Bytes, uploadToR2 } from "./r2";

vi.mock("./generation-execution-engine", async (original) => ({
  ...(await original<typeof import("./generation-execution-engine")>()),
  getGenerationExecutionEngine: () =>
    process.env.SELF_HOST_MODE === "true" ? "legacy_worker" : "cloudflare_workflow",
}));
vi.mock("./media-resource-access", async (original) => ({
  ...(await original<typeof import("./media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
}));
vi.mock("./r2", async (original) => ({
  ...(await original<typeof import("./r2")>()),
  readR2Bytes: vi.fn(),
  uploadToR2: vi.fn(),
}));
vi.mock("./internal-media/video-probe", () => ({ probeUploadedVideo: vi.fn() }));

const url = "https://cdn.berryon.ai/assets/owner/input.mp4";
const bytes = Buffer.from("0000ftypmp42");
const meta = { width: 640, height: 480, duration: 6.25 };
const aiService = { canExecuteModel: () => true, canExecuteProvider: () => true };
function submission(userId: string) {
  return {
    type: "video_generate" as const,
    userId,
    projectId: null,
    aiService,
    request: {
      model: "muse-video-2" as const,
      prompt: "pan @Video1",
      duration: 5,
      aspectRatio: "16:9" as const,
      referenceVideos: [url, url],
      referenceVideoSeconds: [4, 4],
    },
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(readR2Bytes).mockResolvedValue(bytes);
  vi.mocked(probeUploadedVideo).mockResolvedValue(meta);
  vi.mocked(uploadToR2).mockImplementation(async ({ key, data }) => ({
    key,
    url: `https://cdn.berryon.ai/${key}`,
    size: data.length,
  }));
});
afterEach(() => vi.unstubAllEnvs());

describe("Muse reference video admission", () => {
  it.each(["first", "first-as-reference", "mixed"])(
    "pins mutable %s references without changing the retry identity",
    async (mode) => {
      const account = await createTestUser({ balanceMicroUsd: 5_000_000 });
      const frame = "https://cdn.berryon.ai/assets/owner/first.png";
      const audio = "https://cdn.berryon.ai/assets/owner/sound.ogg";
      const png = await sharp({
        create: { width: 2100, height: 90, channels: 3, background: "blue" },
      })
        .png()
        .toBuffer();
      vi.mocked(readR2Bytes).mockImplementation(async (key) =>
        key.endsWith(".png") ? png : Buffer.from("OggS audio"),
      );
      const request = {
        model: "muse-video-2" as const,
        duration: 5,
        prompt: "move",
        aspectRatio: "16:9" as const,
        ...(mode === "mixed"
          ? { referenceImages: [frame, frame], referenceAudios: [audio, audio] }
          : {
              videoInputMode: "first-frame" as const,
              ...(mode === "first" ? { startImage: frame } : { referenceImages: [frame] }),
            }),
      };
      const input = { ...submission(account.id), request };
      const options = {
        idempotencyKey: crypto.randomUUID(),
        approvalIsCap: true,
        approvedMicroUsd: quoteVideoMicroUsd({ modelId: request.model, duration: request.duration })
          .microUsd,
      };
      const task = await submitGenerationTask(input, options);
      const [row] = await getDb()
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, task.id));
      const spec = readGenerationExecutionSpec(row.requestPayload);
      expect(row.requestPayload).toMatchObject({ payload: request });
      expect(row.requestPayload).not.toHaveProperty("inputPreparation");
      expect(JSON.stringify(spec?.input)).not.toContain("/assets/");
      const verified = readMuseAssets(request, spec);
      const image = verified.startImage ?? verified.referenceImages?.[0];
      expect(image).toContain("/generation-prepared/muse/");
      expect(readR2Bytes).toHaveBeenCalledWith("assets/owner/first.png", MAX_ASSET_IMAGE_SIZE);
      expect((await sharp(vi.mocked(uploadToR2).mock.calls[0][0].data).metadata()).width).toBe(
        2048,
      );
      if (mode === "mixed") {
        expect(verified.referenceAudios?.[0]).toMatch(/generation-prepared.*\.ogg$/);
        expect(readR2Bytes).toHaveBeenCalledWith("assets/owner/sound.ogg", MAX_ASSET_AUDIO_SIZE);
        expect(spec?.input).toMatchObject({
          image_urls: [image, image],
          audio_urls: verified.referenceAudios,
        });
      } else expect(spec?.input.first_frame_image).toBe(image);
      vi.clearAllMocks();
      expect((await submitGenerationTask(input, options)).id).toBe(task.id);
      await expect(refreshMuseVideoSnapshots(account.id, row.requestPayload)).resolves.toEqual(
        spec,
      );
      expect(readR2Bytes).not.toHaveBeenCalled();
      const stale = JSON.parse(
        JSON.stringify(row.requestPayload).replaceAll(/\/muse\/[^/]+\//g, "/muse/2025-01-01/"),
      );
      const changedImage = await sharp({
        create: { width: 100, height: 90, channels: 3, background: "red" },
      })
        .png()
        .toBuffer();
      vi.mocked(readR2Bytes).mockImplementation(async (key) =>
        key.endsWith(".png")
          ? mode === "mixed"
            ? png
            : changedImage
          : Buffer.from("OggS changed"),
      );
      await expect(refreshMuseVideoSnapshots(account.id, stale)).rejects.toMatchObject({
        code: "GENERATION_RETRY_INPUT_CHANGED",
      });
    },
  );
  it("rejects oversized audio and unrecognized asset formats before dispatch", async () => {
    vi.mocked(readR2Bytes).mockRejectedValueOnce(new Error("size limit"));
    const request = submission("owner").request;
    for (const ext of ["mp3", "zip", "wav"]) {
      await expect(
        prepareMuseAssets("owner", {
          ...request,
          referenceAudios: [`https://cdn.berryon.ai/assets/owner/audio.${ext}`],
        }),
      ).rejects.toMatchObject({ status: 400, details: { field: "referenceAudios" } });
    }
    expect(uploadToR2).not.toHaveBeenCalled();
  });
  it("never reads an inaccessible object", async () => {
    vi.mocked(assertMediaResourceAccess).mockRejectedValueOnce(new Error("no access"));
    await expect(submitGenerationTask(submission("unknown"))).rejects.toThrow("no access");
    expect(readR2Bytes).not.toHaveBeenCalled();
  });

  it.each([undefined, 3.99, 15.01, Infinity])(
    "rejects invalid measured duration %s before billing",
    async (duration) => {
      vi.mocked(probeUploadedVideo).mockResolvedValue({ ...meta, duration });
      await expect(prepareMuseReferenceVideos("owner", [url, url])).rejects.toMatchObject({
        code: "INVALID_VIDEO_PARAMETERS",
      });
    },
  );

  it("rejects unreadable or oversized objects without invoking ffprobe", async () => {
    vi.mocked(readR2Bytes)
      .mockRejectedValueOnce(new Error("size limit"))
      .mockResolvedValueOnce(Buffer.from("#EXTM3U"));
    for (let i = 0; i < 2; i++)
      await expect(prepareMuseReferenceVideos("owner", [url])).rejects.toMatchObject({
        status: 400,
      });
    expect(readR2Bytes).toHaveBeenCalledWith(
      "assets/owner/input.mp4",
      MAX_BUFFERED_VIDEO_REFERENCE_SIZE,
    );
    expect(probeUploadedVideo).not.toHaveBeenCalled();
    expect(uploadToR2).not.toHaveBeenCalled();
    expect(() => museVideoSnapshots(null, 1)).toThrow();
  });

  it("bills all measured slots once, pins the probed bytes, and replays without reading mutable inputs", async () => {
    const account = await createTestUser({ balanceMicroUsd: 5_000_000 });
    const input = submission(account.id);
    const options = { idempotencyKey: crypto.randomUUID(), approvalIsCap: true };
    const approvedMicroUsd = quoteVideoMicroUsd({
      modelId: "muse-video-2",
      duration: 5,
      referenceVideoSeconds: [6.25, 6.25],
    }).microUsd;
    await expect(
      submitGenerationTask(input, { ...options, approvedMicroUsd: approvedMicroUsd - 1 }),
    ).rejects.toMatchObject({
      code: "QUOTE_CHANGED",
      details: { microUsd: approvedMicroUsd, referenceVideoSeconds: [6.25, 6.25] },
    });
    const db = getDb();
    expect(
      await db.select().from(balanceLedger).where(eq(balanceLedger.userId, account.id)),
    ).toHaveLength(0);
    vi.clearAllMocks();
    const task = await submitGenerationTask(input, { ...options, approvedMicroUsd });
    const [row] = await db.select().from(generationTasks).where(eq(generationTasks.id, task.id));
    expect(row).toMatchObject({
      provider: "apimart",
      executionEngine: "cloudflare_workflow",
      reservedMicroUsd: approvedMicroUsd,
      requestPayload: {
        payload: { referenceVideos: [url, url], referenceVideoSeconds: [6.25, 6.25] },
        executionSpec: {
          adapterKind: "apimart-video",
          endpoint: "v1/videos/generations",
          input: { model: "muse-video-2-ext", generation_type: "video_to_video" },
        },
      },
    });
    const { key } = vi.mocked(uploadToR2).mock.calls[0][0];
    expect(key).toMatch(/^generation-prepared\/muse\/\d{4}-\d{2}-\d{2}\/[a-f0-9]{64}\.mp4$/);
    const snapshot = `https://cdn.berryon.ai/${key}`;
    expect(row.requestPayload).toMatchObject({
      executionSpec: { input: { video_urls: [snapshot, snapshot] } },
    });
    expect(uploadToR2).toHaveBeenCalledWith(
      expect.objectContaining({ data: bytes, onlyIfAbsent: true }),
    );
    expect((await submitGenerationTask(input, options)).id).toBe(task.id);
    expect(readR2Bytes).toHaveBeenCalledTimes(1);
    expect(probeUploadedVideo).toHaveBeenCalledTimes(1);
    expect(uploadToR2).toHaveBeenCalledTimes(1);
    expect(
      await db.select().from(balanceLedger).where(eq(balanceLedger.userId, account.id)),
    ).toHaveLength(1);

    const stale = JSON.parse(
      JSON.stringify(row.requestPayload).replaceAll(
        snapshot,
        snapshot.replace(/\/muse\/[^/]+\//, "/muse/2024-01-01/"),
      ),
    );
    await db
      .update(generationTasks)
      .set({ status: "failed", requestPayload: stale })
      .where(eq(generationTasks.id, task.id));
    vi.mocked(readR2Bytes).mockResolvedValueOnce(Buffer.from("0000ftypchanged"));
    await expect(refreshMuseVideoSnapshots(account.id, stale)).rejects.toMatchObject({
      code: "GENERATION_RETRY_INPUT_CHANGED",
    });
    const retry = {
      userId: account.id,
      taskIds: [task.id],
      retryRequestId: crypto.randomUUID(),
      aiService,
    };
    const [newTask] = await retryGenerationTasks(retry);
    const [fresh] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, newTask.id));
    expect(fresh.requestPayload).toMatchObject({
      executionSpec: { input: { video_urls: [snapshot, snapshot] } },
    });
    expect((await retryGenerationTasks(retry))[0].id).toBe(newTask.id);
  });

  it("uses APIMart verified inputs in the self-host worker without a platform charge", async () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    vi.stubEnv("APIMART_API_KEY", "test-apimart-key");
    const account = await createTestUser({ balanceMicroUsd: 0 });
    const task = await submitGenerationTask(submission(account.id));
    const [row] = await getDb()
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, task.id));
    expect(row).toMatchObject({
      provider: "apimart",
      executionEngine: "legacy_worker",
      reservedMicroUsd: 0,
      requestPayload: {
        executionSpec: {
          adapterKind: "apimart-video",
          endpoint: "v1/videos/generations",
          input: {
            model: "muse-video-2-ext",
            generation_type: "video_to_video",
            video_urls: [
              expect.stringContaining("generation-prepared/"),
              expect.stringContaining("generation-prepared/"),
            ],
          },
        },
      },
    });
  });
});
