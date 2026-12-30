import { MAX_BUFFERED_VIDEO_REFERENCE_SIZE } from "@repo/shared";
import sharp from "sharp";
import { FormData, Request as ProviderRequest } from "undici";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApimartMidjourneyAdapter } from "./apimart-midjourney-adapter";
import { ApimartVideoGenerationAdapter } from "./apimart-video-adapter";
import * as r2 from "./r2";
import {
  isSelfHostLocalMediaUrl,
  resolveUpstreamImageUrl,
  resolveUpstreamReferenceUrl,
} from "./resolve-upstream-media-url";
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
  expect(read).toHaveBeenCalledWith("projects/test.mp4", MAX_BUFFERED_VIDEO_REFERENCE_SIZE);
  expect(requests).toEqual([
    "https://custom.example/v1/uploads/videos?retention_days=3",
    "https://custom.example/v1/videos/generations",
  ]);
});

it("sends a smaller copy of a large reference image but never of an image being edited", async () => {
  const large = { width: 5000, height: 2500, channels: 3 as const, background: "white" };
  const png = await sharp({ create: large }).png().toBuffer();
  vi.spyOn(r2, "readR2Bytes").mockResolvedValue(png);
  expect(await resolveUpstreamImageUrl(imageUrl)).toBe(
    `data:image/png;base64,${png.toString("base64")}`,
  );
  const sent = await resolveUpstreamReferenceUrl(imageUrl);
  expect(sent).toMatch(/^data:image\/jpeg;base64,/);
  const bytes = Buffer.from(sent.split(",")[1], "base64");
  expect(await sharp(bytes).metadata()).toMatchObject({ width: 4096, height: 2048 });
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

it.each([
  "[::]",
  "[::ffff:127.0.0.1]",
  "[febf::1]",
  "100.64.0.1",
  "100.127.255.255",
  "localhost.",
  "rustfs",
])("detects private upload host %s", (host) => {
  expect(isSelfHostLocalMediaUrl(`https://${host}/file`)).toBe(true);
});

it.each(["8.8.8.8", "100.128.0.1", "[2606:4700:4700::1111]", "cdn.example.com"])(
  "keeps public host %s",
  (host) => {
    expect(isSelfHostLocalMediaUrl(`https://${host}/file`)).toBe(false);
  },
);

it.each(["happywan", "magi-2"] as const)(
  "stages local reference clips in order for %s",
  async (model) => {
    const read = vi.spyOn(r2, "readR2Bytes").mockResolvedValue(Buffer.from("clip"));
    const publicClip = "https://cdn.example.com/public.mp4";
    const uploads: string[] = [];
    const adapter = new ApimartVideoGenerationAdapter({
      apiKey: "personal",
      fetch: async (url, init) => {
        if (url.includes("/uploads/")) {
          expect(init?.headers?.Authorization).toBe("Bearer personal");
          uploads.push(url);
          if (!(init?.body instanceof FormData)) throw new Error("Expected multipart upload");
          const file = init.body.get("file") as File;
          expect(file.type).toBe(url.includes("/videos?") ? "video/mp4" : "audio/mpeg");
          return Response.json({ url: `https://uploads.example.com/${file.name}` });
        }
        expect(JSON.parse(String(init?.body))).toMatchObject({
          video_urls: [publicClip, "https://uploads.example.com/source.mp4"],
          audio_urls: ["https://uploads.example.com/source.mp3"],
        });
        return Response.json({ error: { message: "stop after submit" } }, { status: 400 });
      },
    });
    await expect(
      adapter.generateVideo({
        prompt: "Animate",
        model,
        videoInputMode: "reference",
        referenceVideos: [publicClip, `${origin}/projects/video.mp4`],
        referenceVideoSeconds: [3, 3],
        referenceAudios: [`${origin}/projects/audio.mp3`],
        referenceAudioSeconds: [3],
      }),
    ).rejects.toThrow("stop after submit");
    expect(read).toHaveBeenCalledTimes(2);
    expect(uploads).toEqual([
      "https://api.apimart.ai/v1/uploads/videos?retention_days=3",
      "https://api.apimart.ai/v1/uploads/audios?retention_days=3",
    ]);
  },
);

it("stages local frames for HTTPS-only generation", async () => {
  const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "red" } })
    .png()
    .toBuffer();
  vi.spyOn(r2, "readR2Bytes").mockResolvedValue(png);
  const staged = "https://uploads.example.com/start.png";
  const adapter = new ApimartVideoGenerationAdapter({
    apiKey: "personal",
    fetch: async (url, init) => {
      if (url.endsWith("/uploads/images?retention_days=3")) return Response.json({ url: staged });
      expect(JSON.parse(String(init?.body))).toMatchObject({ image_urls: [staged] });
      return Response.json({ error: { message: "stop after submit" } }, { status: 400 });
    },
  });
  await expect(
    adapter.generateVideo({
      prompt: "Animate",
      model: "grok-imagine-video-1.5",
      startImage: imageUrl,
    }),
  ).rejects.toThrow("stop after submit");
});

it("rejects private staged URLs and unsupported local audio before generation", async () => {
  vi.spyOn(r2, "readR2Bytes").mockResolvedValue(Buffer.from("clip"));
  const fetch = vi.fn(async () => Response.json({ url: "https://[::ffff:127.0.0.1]/audio.mp3" }));
  const adapter = new ApimartVideoGenerationAdapter({ apiKey: "personal", fetch });
  for (const [extension, error] of [
    ["ogg", "Unsupported APIMart audio upload format"],
    ["mp3", "did not return a public URL"],
  ] as const) {
    await expect(
      adapter.generateVideo({
        prompt: "Animate",
        model: "happywan",
        referenceAudios: [`${origin}/projects/audio.${extension}`],
        referenceAudioSeconds: [3],
      }),
    ).rejects.toThrow(error);
  }
  expect(fetch).toHaveBeenCalledTimes(1);
});
