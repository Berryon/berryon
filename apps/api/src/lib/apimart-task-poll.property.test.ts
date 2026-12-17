import fc from "fast-check";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApimartImageGenerationAdapter } from "./apimart-image-adapter";
import { ApimartMidjourneyAdapter } from "./apimart-midjourney-adapter";
import { ApimartTimeoutError, type ProviderFetch } from "./apimart-provider-http";
import { ApimartVideoGenerationAdapter } from "./apimart-video-adapter";

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const accepted = () => Response.json({ data: [{ task_id: "task-1" }] });
const statusUrl = "https://api.apimart.ai/v1/tasks/task-1?language=zh";
const retryAfter = () => Response.json({}, { status: 429, headers: { "Retry-After": "1" } });

function generate(fetch: ProviderFetch, timeoutMs?: number) {
  return new ApimartVideoGenerationAdapter({ apiKey: "test", fetch, timeoutMs }).generateVideo({
    model: timeoutMs ? "kling-v3-pro" : "happywan",
    duration: 5,
    aspectRatio: "16:9",
    prompt: "A fox",
  });
}

it("recovers HappyWan status after a slow GET without a second submission", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.constantFrom("headers", "body", "socket"), { minLength: 1, maxLength: 3 }),
      async (faults) => {
        let polls = 0;
        const requests: string[] = [];
        const result = generate(async (url, init) => {
          requests.push(init?.method === "POST" ? "submit" : url);
          if (init?.method === "POST") return accepted();
          if (url === "https://example.com/video") return new Response("video");
          switch (faults[polls++]) {
            case "headers":
              return new Promise<Response>((_, reject) =>
                init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))),
              );
            case "body":
              return new Response(new ReadableStream());
            case "socket":
              throw new TypeError("fetch failed");
            default:
              return Response.json({
                data: {
                  status: "completed",
                  result: { videos: [{ url: "https://example.com/video" }] },
                },
              });
          }
        }).catch((error: unknown) => error);
        await vi.runAllTimersAsync();
        expect(await result).toMatchObject({
          providerRequestId: "task-1",
          videoData: Buffer.from("video"),
        });
        expect(requests).toEqual([
          "submit",
          ...Array(faults.length + 1).fill(statusUrl),
          "https://example.com/video",
        ]);
      },
    ),
    { numRuns: 12, examples: [[["headers"]], [["body"]], [["socket"]]] },
  );
});

it.each(["seedream-5-lite", "midjourney-v7"] as const)(
  "preserves %s terminal errors after a transient status failure",
  async (model) => {
    const fetch = vi
      .fn<ProviderFetch>()
      .mockResolvedValueOnce(accepted())
      .mockRejectedValueOnce(Object.assign(new Error("socket closed"), { code: "ECONNRESET" }))
      .mockResolvedValue(
        Response.json({ data: { status: "failed", error: { message: "rejected" } } }),
      );
    const Adapter =
      model === "midjourney-v7" ? ApimartMidjourneyAdapter : ApimartImageGenerationAdapter;
    const result = new Adapter({ apiKey: "test", fetch })
      .generateImages({ model, prompt: "A fox" })
      .catch((error: unknown) => error);
    await vi.runAllTimersAsync();
    expect(await result).toMatchObject({ taskError: { message: "rejected" } });
    expect(
      fetch.mock.calls.map(([url, init]) => (init?.method === "POST" ? "submit" : url)),
    ).toEqual(["submit", statusUrl, statusUrl]);
  },
);

it("shares the status retry limit across timeouts and rate limits", async () => {
  const fetch = vi
    .fn<ProviderFetch>()
    .mockResolvedValueOnce(accepted())
    .mockResolvedValueOnce(retryAfter())
    .mockRejectedValueOnce(new ApimartTimeoutError("timeout"))
    .mockImplementation(async () => retryAfter());
  const result = generate(fetch).catch((error: unknown) => error);
  await vi.runAllTimersAsync();
  expect(await result).toMatchObject({ status: 429 });
  expect(fetch).toHaveBeenCalledTimes(5);
});

it("never waits beyond the remaining status deadline", async () => {
  const fetch = vi
    .fn<ProviderFetch>()
    .mockResolvedValueOnce(accepted())
    .mockImplementation(async () => retryAfter());
  const start = Date.now();
  const result = generate(fetch, 100).catch((error: unknown) => error);
  await vi.runAllTimersAsync();
  expect(await result).toBeInstanceOf(Error);
  expect(Date.now() - start).toBeLessThanOrEqual(100);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("does not retry an ambiguous POST timeout", async () => {
  const fetch = vi
    .fn<ProviderFetch>()
    .mockRejectedValue(new ApimartTimeoutError("POST timed out after 429ms"));
  const result = generate(fetch).catch((error: unknown) => error);
  await vi.runAllTimersAsync();
  expect(await result).toBeInstanceOf(ApimartTimeoutError);
  expect(fetch).toHaveBeenCalledOnce();
});

it("stops at the total deadline even if the status response stalls", async () => {
  const fetch = vi
    .fn<ProviderFetch>()
    .mockResolvedValueOnce(accepted())
    .mockImplementation(async () => new Response(new ReadableStream()));
  const start = Date.now();
  const result = generate(fetch, 100).catch((error: unknown) => error);
  await vi.runAllTimersAsync();
  expect(await result).toBeInstanceOf(ApimartTimeoutError);
  expect(Date.now() - start).toBe(100);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("does not mistake an API rejection mentioning a timeout for a transport failure", async () => {
  const fetch = vi
    .fn<ProviderFetch>()
    .mockResolvedValueOnce(accepted())
    .mockImplementation(async () =>
      Response.json({ error: { message: "invalid timeout" } }, { status: 400 }),
    );
  const result = generate(fetch).catch((error: unknown) => error);
  await vi.runAllTimersAsync();
  expect(await result).toMatchObject({ status: 400 });
  expect(fetch).toHaveBeenCalledTimes(2);
});

it.each(["task_e14293a1f2", "rate limit"])(
  "does not resubmit a truncated success containing %s",
  async (id) => {
    const fetch = vi
      .fn<ProviderFetch>()
      .mockImplementation(async () => new Response(`{"code":200,"data":[{"task_id":"${id}"`));
    const result = generate(fetch).catch((error: unknown) => error);
    await vi.runAllTimersAsync();
    expect(await result).toBeInstanceOf(Error);
    expect(fetch).toHaveBeenCalledOnce();
  },
);

it("honors explicit non-JSON HTTP 429 responses within the submission deadline", async () => {
  const fetch = vi
    .fn<ProviderFetch>()
    .mockImplementation(
      async () => new Response("Busy", { status: 429, headers: { "Retry-After": "1" } }),
    );
  const start = Date.now();
  const result = generate(fetch, 1500).catch((error: unknown) => error);
  await vi.runAllTimersAsync();
  expect(await result).toMatchObject({ status: 429 });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(Date.now() - start).toBe(1000);
});
