import { videoToolSchema } from "@repo/shared";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import decompose from "./decompose";
import editVideo from "./edit-video";
import expand from "./expand";
import inpaint from "./inpaint";
import removeBackground from "./remove-background";
import upscale from "./upscale";
import vectorize from "./vectorize";

const submit = vi.hoisted(() => vi.fn());
vi.mock("../../lib/generation-task-service", () => ({
  submitGenerationTask: submit,
  GenerationTaskSubmissionError: class extends Error {},
}));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: async () => ({ user: { id: "user" } }),
}));
vi.mock("./helpers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./helpers")>()),
  checkAIRateLimit: () => null,
}));

const projectId = "00000000-0000-4000-8000-000000000001";
const imageData = "https://img.berryon.ai/projects/p/images/image.png";
const source = { projectId, imageData };
const app = new Hono()
  .use("*", async (c, next) => {
    c.set("aiService", { isConfigured: () => true } as never);
    await next();
  })
  .route("/decompose", decompose)
  .route("/edit-video", editVideo)
  .route("/expand", expand)
  .route("/inpaint", inpaint)
  .route("/remove-background", removeBackground)
  .route("/upscale", upscale)
  .route("/vectorize", vectorize);
const cases = [
  { path: "/decompose", type: "image_decompose", body: { projectId, imageUrl: imageData } },
  {
    path: "/edit-video",
    type: "video_edit",
    body: {
      projectId,
      prompt: "change lighting",
      videoUrl: "https://img.berryon.ai/projects/p/videos/clip.mp4",
      inputDuration: 5,
      inputWidth: 640,
      inputHeight: 480,
    },
  },
  {
    path: "/expand",
    type: "image_expand",
    body: {
      ...source,
      sourceWidth: 640,
      sourceHeight: 480,
      targetWidth: 800,
      targetHeight: 600,
      offsetX: 80,
      offsetY: 60,
    },
  },
  {
    path: "/inpaint",
    type: "image_inpaint",
    body: { ...source, prompt: "edit", maskData: imageData },
  },
  { path: "/remove-background", type: "image_background_remove", body: source },
  {
    path: "/upscale",
    type: "image_upscale",
    body: { ...source, engine: "nano-banana-3", targetResolution: "4K" },
  },
  { path: "/vectorize", type: "image_vectorize", body: source },
];
function post(path: string, body: object) {
  return app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", "Idempotency-Key": "attempt-1" },
    body: JSON.stringify(body),
  });
}
beforeEach(() => {
  submit.mockReset().mockResolvedValue({ id: "task", status: "queued" });
});
describe.each(cases)("$path", ({ path, type, body }) => {
  it("forwards the cap and idempotency key separately from the validated task input", async () => {
    for (const approvedMicroUsd of [undefined, 0, 123_456]) {
      const res = await post(path, { ...body, approvedMicroUsd });
      expect(res.status, await res.text()).toBe(201);
      const [command, options] = submit.mock.calls.at(-1)!;
      expect(command.type).toBe(type);
      expect(command.request).toMatchObject(body);
      expect(command.request).not.toHaveProperty("approvedMicroUsd");
      expect(options).toEqual({
        idempotencyKey: "attempt-1",
        approvedMicroUsd,
        approvalIsCap: true,
      });
    }
    expect(submit).toHaveBeenCalledTimes(3);
  });
  it("rejects malformed ceilings before submitting any task", async () => {
    for (const approvedMicroUsd of [-1, 1.5, "100", null, Number.MAX_SAFE_INTEGER + 1]) {
      expect((await post(path, { ...body, approvedMicroUsd })).status).toBe(400);
    }
    expect(submit).not.toHaveBeenCalled();
  });
});
it("retains model and geometry constraints with an approval", async () => {
  expect(
    (
      await post("/upscale", {
        ...source,
        engine: "seedvr",
        targetResolution: "4K",
        approvedMicroUsd: 123,
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await post("/expand", {
        ...source,
        sourceWidth: 800,
        sourceHeight: 600,
        targetWidth: 800,
        targetHeight: 600,
        offsetX: 0,
        offsetY: 0,
        approvedMicroUsd: 123,
      })
    ).status,
  ).toBe(400);
  expect(submit).not.toHaveBeenCalled();
});

it("quotes verified video metadata without submitting and separates the exact approval", async () => {
  const media = await import("../../lib/media-resource-access");
  const tools = await import("../../lib/video-tools");
  const videoUrl = "https://cdn.berryon.ai/input.mp4";
  const access = vi.spyOn(media, "assertMediaResourceAccess").mockResolvedValue(undefined);
  const probe = vi.spyOn(tools, "inspectToolClip").mockResolvedValue({
    bytes: Buffer.alloc(0),
    mov: false,
    happyWan: true,
    factors: [2],
    source: { videoUrl, inputWidth: 640, inputHeight: 360, inputDuration: 5, frames: 120 },
  });
  try {
    const response = await post("/edit-video/quote", {
      videoUrl,
      projectId,
      tool: "upscale",
      inputWidth: 1,
      frames: 1,
    });
    expect(response.status).toBe(200);
    const { data } = z
      .object({
        data: z.object({
          choices: z.array(
            z.object({ input: videoToolSchema, approvedMicroUsd: z.number().int() }),
          ),
        }),
      })
      .parse(await response.json());
    expect(access).toHaveBeenCalledWith("user", [videoUrl]);
    expect(probe).toHaveBeenCalledWith(videoUrl);
    expect(submit).not.toHaveBeenCalled();
    const [{ input, approvedMicroUsd }] = data.choices;
    expect(approvedMicroUsd).toBe(132710);
    expect(input).toMatchObject({
      inputWidth: 640,
      frames: 120,
      model: "fal-ai/seedvr/upscale/video",
    });
    expect((await post("/edit-video", { ...input, approvedMicroUsd })).status).toBe(201);
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ request: input }), {
      idempotencyKey: "attempt-1",
      approvedMicroUsd,
      approvalIsCap: false,
    });
  } finally {
    probe.mockRestore();
    access.mockRestore();
  }
});
