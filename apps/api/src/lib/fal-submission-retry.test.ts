import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateFalImages, generateFalVideo } from "./fal-ai";
import { getFalClient, runWithUserMediaByok } from "./media-byok-context";

vi.mock("./fal-expand-image", () => ({ expandFalImage: vi.fn() }));
vi.mock("../env", () => ({ env: { FAL_KEY: "test-server-key", SELF_HOST_MODE: true } }));

const transport = vi.fn<typeof fetch>();
const submitted = () => Response.json({ request_id: "accepted" });
const throttled = () => Response.json({ message: "Too many requests" }, { status: 429 });
const posts = () => transport.mock.calls.filter(([, init]) => init?.method === "POST");
const submit = () =>
  getFalClient().queue.submit("fal-ai/nano-banana-2", { input: { prompt: "cup" } });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubGlobal("fetch", transport.mockReset());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it.each(["server", "personal"])("does not repeat an ambiguous %s POST", async (key) => {
  const context = key === "server" ? undefined : { falApiKey: "test-personal-key" };
  await runWithUserMediaByok(context, async () => {
    for (const status of [502, 503, 504]) {
      transport.mockReset().mockImplementation(async () => new Response(null, { status }));
      const check = expect(submit()).rejects.toThrow(String(status));
      await Promise.all([vi.runAllTimersAsync(), check]);
      expect(posts()).toHaveLength(1);
    }
  });
});

it.each(["network", "body"])("does not repeat a POST after a %s failure", async (stage) => {
  transport.mockImplementation(async () => {
    const failure = new TypeError("fetch failed", {
      cause: Object.assign(new Error("reset"), { code: "ECONNRESET" }),
    });
    if (stage === "network") throw failure;
    return new Response(new ReadableStream({ start: (controller) => controller.error(failure) }), {
      headers: { "content-type": "application/json" },
    });
  });
  const check = expect(submit()).rejects.toThrow("submission");
  await Promise.all([vi.runAllTimersAsync(), check]);
  expect(posts()).toHaveLength(1);
});

it("can retry a clearly rejected submission", async () => {
  transport.mockResolvedValueOnce(throttled()).mockResolvedValueOnce(submitted());
  const check = expect(submit()).resolves.toMatchObject({ request_id: "accepted" });
  await Promise.all([vi.runAllTimersAsync(), check]);
  expect(posts()).toHaveLength(2);
});

it("does not poll or resubmit without a valid receipt", async () => {
  transport.mockResolvedValueOnce(Response.json({ request_id: " " }));
  await expect(generateFalImages({ prompt: "cup" })).rejects.toThrow("submission");
  expect(transport).toHaveBeenCalledOnce();
});

it("only retries the result read if the queue already finished", async () => {
  transport.mockImplementation(async (url, init) => {
    if (init?.method === "POST") return submitted();
    if (String(url).includes("/status")) return Response.json({ status: "COMPLETED" });
    return throttled();
  });
  const generation = generateFalImages({ prompt: "cup" });
  const check = expect(generation).rejects.toMatchObject({ status: 429 });
  await Promise.all([vi.runAllTimersAsync(), check]);
  expect(posts()).toHaveLength(1);
  expect(
    transport.mock.calls.filter(([url]) => String(url).endsWith("/requests/accepted")).length,
  ).toBeGreaterThan(1);
});

it.each(["image", "video"])("keeps polling the accepted %s without resubmitting", async (kind) => {
  transport.mockImplementation(async (_, init) =>
    init?.method === "POST" ? submitted() : throttled(),
  );
  const onProviderRequestId = vi.fn();
  const generation =
    kind === "image"
      ? generateFalImages({ prompt: "cup", model: "nano-banana-2", onProviderRequestId })
      : generateFalVideo({ prompt: "cup", model: "kling-v3-pro", onProviderRequestId });
  const check = expect(generation).rejects.toMatchObject({ status: 429 });
  await Promise.all([vi.runAllTimersAsync(), check]);
  expect(onProviderRequestId).toHaveBeenCalledExactlyOnceWith("accepted");
  expect(posts()).toHaveLength(1);
  expect(transport.mock.calls.length).toBeGreaterThan(2);
});

it("does not record self-host recovery metadata on hosted fal submissions", async () => {
  vi.stubEnv("SELF_HOST_MODE", "false");
  transport.mockResolvedValueOnce(submitted());
  const onFalAccepted = vi.fn();
  await runWithUserMediaByok({ falApiKey: "personal", onFalAccepted }, submit);
  expect(onFalAccepted).not.toHaveBeenCalled();
  expect(posts()).toHaveLength(1);
});
