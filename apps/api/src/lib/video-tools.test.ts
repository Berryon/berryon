import { parseGenerationExecutionSpec } from "@repo/generation-core";
import { quoteVideoToolMicroUsd, videoToolSchema } from "@repo/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { compileGenerationExecutionSpec } from "./generation-execution-spec";
import { probeToolVideo } from "./internal-media/video-probe";
import { pinMuseMedia } from "./muse-reference-assets";
import { inspectToolClip, pinToolClip, videoToolChoices } from "./video-tools";

vi.mock("./generation-task-service-helpers", () => ({
  GenerationTaskSubmissionError: class extends Error {
    constructor(
      message: string,
      readonly status: number,
      readonly code: string,
    ) {
      super(message);
    }
  },
}));
vi.mock("./media-resource-access", () => ({ mediaResourceKey: () => "source.mp4" }));
vi.mock("./r2", () => ({ readR2Bytes: async () => Buffer.from("0000ftypmp42") }));
vi.mock("./internal-media/video-probe", () => ({ probeToolVideo: vi.fn() }));
vi.mock("./muse-reference-assets", () => ({
  pinMuseMedia: vi.fn(async () => "https://cdn.berryon.ai/pinned.mp4"),
}));
const url = "https://cdn.berryon.ai/source.mp4";
const projectId = crypto.randomUUID();
const metadata = { width: 640, height: 360, duration: 5, frames: 120, fps: 24, codec: "h264" };
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(probeToolVideo).mockResolvedValue(metadata);
});

it("prices output pixels across verified frames and submits only a factor to fal", async () => {
  const clip = await inspectToolClip(url);
  const input = videoToolChoices(clip, projectId, "upscale")[0];
  expect(quoteVideoToolMicroUsd(input)).toMatchObject({
    supplierMicroUsd: 110592,
    microUsd: 132710,
  });
  const spec = compileGenerationExecutionSpec({ type: "video_edit", request: input }, "fal");
  expect(parseGenerationExecutionSpec(spec)).toMatchObject({
    endpoint: "fal-ai/seedvr/upscale/video",
    input: { video_url: url, upscale_mode: "factor", upscale_factor: 2 },
  });
  for (const change of [{ inputWidth: 1 }, { frames: 1 }, { inputDuration: 1 }, { inputHeight: 1 }])
    await expect(pinToolClip("user", { ...input, ...change })).rejects.toMatchObject({
      code: "INVALID_VIDEO_PARAMETERS",
    });
  expect(pinMuseMedia).not.toHaveBeenCalled();
  await pinToolClip("user", input);
  expect(pinMuseMedia).toHaveBeenCalledOnce();
});
it("binds HappyWan to one direction or same-duration editing with sound and references", async () => {
  const clip = await inspectToolClip(url);
  for (const tool of ["extend", "edit"] as const) {
    const choice = videoToolChoices(clip, projectId, tool)[0];
    const input = videoToolSchema.parse({
      ...choice,
      prompt: "Rain",
      ...(tool === "edit" && { referenceImages: ["https://cdn.berryon.ai/rain.jpg"] }),
    });
    expect(quoteVideoToolMicroUsd(input).microUsd).toBe((5 + (tool === "extend" ? 2 : 5)) * 120000);
    const spec = compileGenerationExecutionSpec({ type: "video_edit", request: input }, "apimart");
    expect(spec?.input).toMatchObject({
      model: "happywan",
      omni_reference_task_type: tool,
      duration: tool === "extend" ? 2 : -1,
      video_urls: [url],
      audio: true,
      ...(tool === "edit" && { image_urls: input.referenceImages }),
    });
  }
});
it("bills input and output using the probed fractional duration", async () => {
  vi.mocked(probeToolVideo).mockResolvedValueOnce({ ...metadata, duration: 5.25, frames: 126 });
  const [input] = videoToolChoices(await inspectToolClip(url), projectId, "edit");
  expect(quoteVideoToolMicroUsd(input).microUsd).toBe(1260000);
});
it("filters unsupported length, frame rate, dimensions, aspect and oversized outputs", async () => {
  for (const bad of [
    { duration: 1 },
    { width: 200 },
    { width: 4000 },
    { fps: 20 },
    { audioCodec: "ac3" },
  ]) {
    vi.mocked(probeToolVideo).mockResolvedValueOnce({ ...metadata, ...bad });
    expect(videoToolChoices(await inspectToolClip(url), projectId, "extend")).toEqual([]);
  }
  vi.mocked(probeToolVideo).mockResolvedValueOnce({ ...metadata, width: 3840, height: 2160 });
  expect(videoToolChoices(await inspectToolClip(url), projectId, "upscale")).toEqual([]);
});
