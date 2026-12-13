import { MAX_VIDEO_UPLOAD_SIZE } from "@repo/shared";
import sharp from "sharp";
import { Request as ProviderRequest } from "undici";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApimartMidjourneyAdapter } from "./apimart-midjourney-adapter";
import { ApimartVideoGenerationAdapter } from "./apimart-video-adapter";
import * as r2 from "./r2";
import { prepareLayerizeImageUrl } from "./seedream-layerize-adapter";

const origin = "http://localhost:8080/media";
const imageUrl = `${origin}/assets/test.png`;
beforeEach(() => {
  vi.stubEnv("S3_PUBLIC_URL", origin);
  vi.stubEnv("SELF_HOST_MODE", "true");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("stages a local video with APIMart multipart upload before submitting the edit", async () => {
  const read = vi.spyOn(r2, "readR2Bytes").mockResolvedValue(Buffer.from("video bytes"));
  const staged = "https://uploads.example.com/input.mp4";
  const requests: string[] = [];
  const adapter = new ApimartVideoGenerationAdapter({
    apiKey: "personal",
    baseUrl: "https://custom.example",
    fetch: async (url, init) => {
      requests.push(url);
      if (url.includes("/uploads/")) {
        expect(init?.headers?.Authorization).toBe("Bearer personal");
        const req = new ProviderRequest(url, { method: "POST", body: init?.body });
        expect(req.headers.get("content-type")).toMatch(/^multipart\/form-data; boundary=/);
        expect(await req.text()).toContain("video bytes");
        return Response.json({ url: staged });
      }
      expect(JSON.parse(String(init?.body))).toMatchObject({ video_url: staged });
      return Response.json({ error: { message: "stop after submit" } }, { status: 400 });
    },
  });
  await expect(
    adapter.editVideo({
      projectId: "p",
      model: "happy-horse",
      videoUrl: `${origin}/projects/test.mp4`,
      inputDuration: 5,
      inputWidth: 640,
      inputHeight: 480,
      resolution: "720p",
      prompt: "sunset",
    }),
  ).rejects.toThrow("stop after submit");
  expect(read).toHaveBeenCalledWith("projects/test.mp4", MAX_VIDEO_UPLOAD_SIZE);
  expect(requests).toEqual([
    "https://custom.example/v1/uploads/videos?retention_days=3",
    "https://custom.example/v1/videos/generations",
  ]);
});

it("reads local Seedream and Midjourney inputs via internal storage and preserves public references", async () => {
  const png = await sharp({ create: { width: 3, height: 2, channels: 3, background: "white" } })
    .png()
    .toBuffer();
  const read = vi.spyOn(r2, "readR2Bytes").mockResolvedValue(png);
  const publicUrl = "https://cdn.berryon.ai/assets/a.png";
  const get = vi.fn();
  const staged = await prepareLayerizeImageUrl(imageUrl, Date.now() + 5000, get);
  expect(staged).toMatch(/^data:image\/png;base64,/);
  expect(get).not.toHaveBeenCalled();
  const adapter = new ApimartMidjourneyAdapter({
    apiKey: "user",
    fetch: async (_, init) => {
      expect(JSON.parse(String(init?.body)).image_urls).toEqual([staged, publicUrl]);
      return Response.json({ error: { message: "stop after submit" } }, { status: 400 });
    },
  });
  await expect(
    adapter.generateImages({
      model: "midjourney-v7",
      prompt: "portrait",
      referenceImages: [imageUrl, publicUrl],
    }),
  ).rejects.toThrow("stop after submit");
  expect(read).toHaveBeenCalledTimes(2);
});
