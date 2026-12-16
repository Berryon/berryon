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
