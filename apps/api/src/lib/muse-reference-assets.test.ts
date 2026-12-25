import {
  type GenerateVideoTaskRequest,
  MAX_ASSET_AUDIO_SIZE,
  MUSE_VIDEO_2_ENDPOINTS,
} from "@repo/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { pinMuseMedia, prepareMuseAssets, readMuseAssets } from "./muse-reference-assets";
import { readR2Bytes, uploadToR2 } from "./r2";

vi.mock("./r2", async (original) => ({
  ...(await original<typeof import("./r2")>()),
  readR2Bytes: vi.fn(),
  uploadToR2: vi.fn(),
}));

const request: GenerateVideoTaskRequest = {
  model: "muse-video-2",
  prompt: "Follow the music",
  duration: 5,
  aspectRatio: "16:9",
};
const source = "https://cdn.berryon.ai/assets/u/track.webm";
const data = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01]);
const changed = expect.objectContaining({ code: "GENERATION_RETRY_INPUT_CHANGED", status: 409 });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(readR2Bytes).mockResolvedValue(data);
  vi.mocked(uploadToR2).mockImplementation(async ({ key, data }) => ({
    key,
    url: `https://cdn.berryon.ai/${key}`,
    size: data.length,
  }));
});

it("binds the snapshot digest to the owner, content type and bytes even with the same extension", async () => {
  const url = await pinMuseMedia("u", data, "webm", "audio/webm");
  expect(uploadToR2).toHaveBeenCalledWith(
    expect.objectContaining({ onlyIfAbsent: true, data, contentType: "audio/webm" }),
  );
  const prior = url.replace(/\/muse\/[^/]+\//, "/muse/2020-01-01/");
  expect(await pinMuseMedia("u", data, "webm", "audio/webm", prior)).toBe(url);
  await expect(pinMuseMedia("v", data, "webm", "audio/webm", prior)).rejects.toMatchObject(changed);
  await expect(pinMuseMedia("u", data, "webm", "video/webm", prior)).rejects.toMatchObject(changed);
  await expect(
    pinMuseMedia("u", Buffer.concat([data, data]), "webm", "audio/webm", prior),
  ).rejects.toMatchObject(changed);
  expect(uploadToR2).toHaveBeenCalledTimes(2);
});

it("does not fall back to mutable images or audio when a snapshot is missing", () => {
  const frame = "https://cdn.berryon.ai/assets/u/first.jpg";
  expect(() => readMuseAssets({ ...request, startImage: frame }, null)).toThrow(changed);
  expect(() => readMuseAssets({ ...request, referenceImages: [frame] }, null)).toThrow(changed);
  expect(() =>
    readMuseAssets(
      { ...request, referenceAudios: [source] },
      {
        adapterKind: "fal-video",
        version: 1,
        endpoint: MUSE_VIDEO_2_ENDPOINTS.reference,
        input: { reference_audio_urls: [source] },
      },
    ),
  ).toThrow(changed);
});

it("keeps repeated WebM audio slots while staging one bounded audio object", async () => {
  const original = { ...request, referenceAudios: [source, source] };
  const pinned = await prepareMuseAssets("u", original);
  expect(readR2Bytes).toHaveBeenCalledExactlyOnceWith("assets/u/track.webm", MAX_ASSET_AUDIO_SIZE);
  expect(uploadToR2).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ contentType: "audio/webm" }),
  );
  const [url] = pinned.referenceAudios!;
  expect(url).toMatch(/\/generation-prepared\/muse\/\d{4}-\d{2}-\d{2}\/[a-f0-9]{64}\.webm$/);
  expect(pinned.referenceAudios).toEqual([url, url]);
  expect(original.referenceAudios).toEqual([source, source]);
  expect(
    readMuseAssets(original, {
      adapterKind: "apimart-video",
      version: 1,
      endpoint: "v1/videos/generations",
      input: { audio_urls: [url, url] },
    }),
  ).toEqual(pinned);
  expect(
    readMuseAssets(original, {
      adapterKind: "fal-video",
      version: 1,
      endpoint: MUSE_VIDEO_2_ENDPOINTS.reference,
      input: { reference_audio_urls: [url, url] },
    }),
  ).toEqual(pinned);
});
