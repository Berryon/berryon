import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateFalImages, generateFalVideo } from "./fal-ai";

const { get, subscribe } = vi.hoisted(() => ({ get: vi.fn(), subscribe: vi.fn() }));
vi.mock("undici", async (load) => ({ ...(await load<typeof import("undici")>()), fetch: get }));
vi.mock("./fal-expand-image", () => ({ expandFalImage: vi.fn() }));
vi.mock("./media-byok-context", () => ({ getFalClient: () => ({ subscribe }) }));

const url = "https://files.example.test/asset?signature=private";
const image = () => generateFalImages({ prompt: "cup", model: "nano-banana-2" });
const video = () =>
  generateFalVideo({ prompt: "cup", model: "kling-v3-pro", duration: 5, aspectRatio: "16:9" });

beforeEach(() => {
  vi.useFakeTimers();
  get.mockReset();
  subscribe
    .mockReset()
    .mockResolvedValue({ requestId: "accepted", data: { images: [{ url }], video: { url } } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it.each(["image", "video"])(
  "recovers a reset and a broken %s body without another submission",
  async (kind) => {
    const reset = new TypeError("fetch failed", {
      cause: Object.assign(new Error("reset"), { code: "ECONNRESET" }),
    });
    const broken = new Response(
      new ReadableStream({
        start(controller) {
          controller.error(reset);
        },
      }),
    );
    get
      .mockRejectedValueOnce(reset)
      .mockResolvedValueOnce(broken)
      .mockResolvedValueOnce(new Response("bytes"));
    const delivery =
      kind === "image"
        ? image().then((r) => r.images[0].imageData)
        : video().then((r) => r.videoData);
    const check = expect(delivery).resolves.toEqual(Buffer.from("bytes"));
    await Promise.all([vi.runAllTimersAsync(), check]);
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(get.mock.calls.map(([target]) => target)).toEqual([url, url, url]);
  },
);

it.each([
  [403, 1],
  [404, 1],
  [503, 3],
  [429, 3],
])("limits retries for HTTP %d to %d downloads", async (status, count) => {
  get.mockImplementation(async () => new Response(null, { status }));
  const check = expect(image()).rejects.toThrow(String(status));
  await Promise.all([vi.runAllTimersAsync(), check]);
  expect(subscribe).toHaveBeenCalledTimes(1);
  expect(get).toHaveBeenCalledTimes(count);
});

it.each(["seedance-2.0", "seedance-2.0-fast"])(
  "sends both %s frames and honors audio=false",
  async (model) => {
    get.mockResolvedValueOnce(new Response("bytes"));
    const startImage = "https://example.com/start.png";
    const endImage = "https://example.com/end.png";
    await generateFalVideo({
      model,
      prompt: "cup",
      videoInputMode: "start-end",
      startImage,
      endImage,
      audio: false,
    });
    const [endpoint, { input }] = subscribe.mock.calls[0];
    expect(endpoint).toMatch(/\/image-to-video$/);
    expect(input).toMatchObject({
      image_url: startImage,
      end_image_url: endImage,
      generate_audio: false,
    });
  },
);

it("preserves a Flow first frame even with empty referenceImages", async () => {
  get.mockResolvedValueOnce(new Response("bytes"));
  const startImage = "https://example.com/start.png";
  await generateFalVideo({
    model: "kling-v3-pro",
    prompt: "cup",
    videoInputMode: "first-frame",
    referenceImages: [],
    startImage,
  });
  const [endpoint, { input }] = subscribe.mock.calls[0];
  expect(endpoint).toBe("fal-ai/kling-video/v3/pro/image-to-video");
  expect(input.start_image_url).toBe(startImage);
  expect(input).not.toHaveProperty("aspect_ratio");
});

it.each(["seedance-2.0", "seedance-2.0-fast", "happy-horse"])(
  "keeps a single explicit %s reference distinct from a first frame",
  async (model) => {
    get.mockResolvedValueOnce(new Response("bytes"));
    const referenceImages = ["https://example.com/ref.png"];
    await generateFalVideo({ model, prompt: "cup", videoInputMode: "reference", referenceImages });
    const [endpoint, { input }] = subscribe.mock.calls[0];
    expect(endpoint).toMatch(/\/reference-to-video$/);
    expect(input.image_urls).toEqual(referenceImages);
    expect(input).not.toHaveProperty("image_url");
  },
);

it("keeps text-only requests in first-frame mode and honors the Seedance 1.5 audio switch", async () => {
  get.mockResolvedValueOnce(new Response("bytes"));
  await generateFalVideo({
    model: "seedance-v1.5-pro",
    prompt: "cup",
    videoInputMode: "first-frame",
    generateAudio: false,
  });
  const [endpoint, { input }] = subscribe.mock.calls[0];
  expect(endpoint).toMatch(/\/text-to-video$/);
  expect(input.generate_audio).toBe(false);
});
