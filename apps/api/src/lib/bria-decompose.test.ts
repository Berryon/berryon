import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterEach, expect, it, vi } from "vitest";
import { db } from "../db";
import { aiImages, generationTasks } from "../db/schema";
import { userByokKeys } from "../db/schema-byok";
import { getDefaultAIService } from "../middleware/services";
import { MockR2Service } from "../test/mocks";
import { createTestProject, createTestUser } from "../test/setup";
import { updateByokSettingsForUser } from "./byok-store";
import { createFalTaskRunner } from "./fal-task-runner";
import { GenerationTaskRepository } from "./generation-task-repository";
import { submitGenerationTask } from "./generation-task-service";
import * as byok from "./media-byok-context";
import * as r2 from "./r2";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function setup() {
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("S3_PUBLIC_URL", "http://localhost:8080/media");
  const user = await createTestUser();
  const project = await createTestProject(user.id);
  const imageUrl = "http://localhost:8080/media/assets/example.png";
  await db.insert(aiImages).values({
    userId: user.id,
    projectId: project.id,
    prompt: "source",
    r2Url: imageUrl,
    r2Key: "assets/example.png",
    width: 128,
    height: 64,
    fileSize: 120,
    mimeType: "image/png",
    mediaType: "image",
    status: "completed",
  });
  await updateByokSettingsForUser(user.id, { falApiKey: "personal-bria" });
  const aiService = getDefaultAIService();
  await submitGenerationTask({
    userId: user.id,
    projectId: project.id,
    aiService,
    type: "image_decompose",
    request: { model: "bria-ad-delayer", imageUrl, textMode: "font" },
  });
  const repo = new GenerationTaskRepository();
  const task = await repo.claimNextQueuedTask({ staleAfterMs: 30000 });
  if (!task) throw new Error("missing queued task");
  return {
    task,
    run: createFalTaskRunner({
      aiService,
      r2Service: new MockR2Service(),
      providerConcurrency: { fal: 1, apimart: 1 },
    }),
  };
}

it("stages RustFS input, sends text_mode to fal and saves ordered image and live text layers", async () => {
  const { task, run } = await setup();
  const png = await sharp({ create: { width: 128, height: 64, channels: 3, background: "white" } })
    .png()
    .toBuffer();
  vi.spyOn(r2, "readR2Bytes").mockResolvedValue(png);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(new Uint8Array(png))),
  );
  const bbox = { x: 0, y: 0, width: 128, height: 64 };
  const upload = vi.fn().mockResolvedValue("https://fal.media/staged.png");
  const subscribe = vi.fn().mockResolvedValue({
    requestId: "request-1",
    data: {
      canvas: { width: 128, height: 64 },
      layers: [
        {
          id: "text_1_font",
          type: "text",
          hidden: true,
          z_order: 1,
          bbox,
          text: "Buy",
          text_style: {
            font_family: "Arial",
            font_weight: 400,
            font_size_px: 14,
            line_height: 1,
            color: "#000000",
          },
        },
        {
          id: "text_1_svg",
          type: "image",
          z_order: 0,
          bbox,
          asset_path: "https://temp.bria.ai/result.png",
        },
      ],
    },
  });
  vi.spyOn(byok, "getFalClient").mockImplementation(() => {
    expect(byok.getActiveFalApiKey()).toBe("personal-bria");
    return { storage: { upload }, subscribe } as unknown as ReturnType<typeof byok.getFalClient>;
  });
  expect(await run(task)).toMatchObject({ status: "succeeded" });
  expect(upload).toHaveBeenCalledOnce();
  expect(subscribe).toHaveBeenCalledWith(
    "bria/ad-delayer",
    expect.objectContaining({
      input: { image_url: "https://fal.media/staged.png", text_mode: "font" },
    }),
  );
  const [saved] = await db.select().from(generationTasks).where(eq(generationTasks.id, task.id));
  expect(saved.results).toMatchObject([
    {
      layerMetadata: {
        decompositionStrategy: "bria-ad-delayer",
        textMode: "font",
        hidden: true,
        pairId: "text_1",
      },
    },
    { layerMetadata: { hidden: false, editable: { kind: "text", text: "Buy" } } },
  ]);
});
it("finalizes a failed task without invoking the server client if the stored key became unreadable", async () => {
  const { task, run } = await setup();
  vi.stubEnv("FAL_KEY", "server");
  await db
    .update(userByokKeys)
    .set({ encryptedKey: "broken" })
    .where(eq(userByokKeys.userId, task.userId));
  const client = vi.spyOn(byok, "getFalClient").mockImplementation(() => {
    throw new Error("unexpected client");
  });
  expect(await run(task)).toMatchObject({
    status: "failed",
    errorCode: "BYOK_CREDENTIALS_UNAVAILABLE",
  });
  expect(client).not.toHaveBeenCalled();
  expect(await new GenerationTaskRepository().getTaskById(task.id)).toMatchObject({
    status: "failed",
  });
});
