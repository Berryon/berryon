import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cloudError, desktopClient, desktopTariffs, secureCloudUrl } from "./desktop-cloud-client";
import {
  onDesktopAccountRejected,
  onDesktopBalanceSpent,
  setDesktopCloudSession,
} from "./desktop-cloud-session";

const session = {
  apiOrigin: "https://cloud.test",
  token: "secret",
  accountId: "a",
  aiSource: "cloud" as const,
  appVersion: "1",
};
beforeEach(() => {
  vi.stubEnv("DESKTOP_MODE", "true");
  setDesktopCloudSession(session);
});
afterEach(() => {
  setDesktopCloudSession(null);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("does not follow redirects, send cookies, accept unsafe origins, or retry as another account", async () => {
  const network = vi.fn(async (_url: unknown, _init?: RequestInit) =>
    Response.json({ success: true, data: { tasks: [{ id: "a", status: "running" }] } }),
  );
  vi.stubGlobal("fetch", network);
  expect(() => secureCloudUrl("http://example.test")).toThrow();
  expect(() => secureCloudUrl("https://a:b@cloud.test")).toThrow();
  const client = desktopClient();
  await client.status("a");
  expect(network.mock.calls[0][1]).toMatchObject({ redirect: "error", credentials: "omit" });
  setDesktopCloudSession({ ...session, accountId: "b" });
  await expect(client.status("a")).rejects.toThrow("CLOUD_SIGN_IN_REQUIRED");
  expect(network).toHaveBeenCalledTimes(1);
  vi.stubEnv("NODE_ENV", "production");
  expect(() => secureCloudUrl("http://127.0.0.1")).toThrow();
});
it("validates envelopes and never includes server diagnostics in failures", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({ success: true, data: { tasks: [{ id: "a", status: "bogus" }] } }),
  );
  await expect(desktopClient().status("a")).rejects.toThrow("CLOUD_UNREACHABLE");
  vi.stubGlobal("fetch", async () =>
    Response.json({ error: { code: "INSUFFICIENT_BALANCE", message: "secret" } }, { status: 402 }),
  );
  await expect(desktopClient().tariffs()).rejects.toThrow("CLOUD_BALANCE_EMPTY");
  expect(cloudError("DESKTOP_CLOUD_DISABLED", 503).code).toBe("CLOUD_FEATURE_UNAVAILABLE");
  expect(cloudError("DESKTOP_TOKEN_INVALID", 401).transient).toBe(true);
  expect(cloudError("DESKTOP_STORAGE_FULL", 429)).toMatchObject({ transient: false });
  expect(cloudError("MODEL_PROVIDER_UNAVAILABLE", 503)).toMatchObject({ transient: false });
  expect(cloudError("RATE_LIMITED", 429).transient).toBe(true);
  expect(cloudError("GENERATION_CONTENT_BLOCKED", 400).code).toBe("GENERATION_CONTENT_BLOCKED");
});
it("uses the cached tariff snapshot during an outage but never to bypass rejection", async () => {
  vi.stubEnv("PGLITE_DATA_DIR", "");
  let now = Date.now();
  const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
  const value = { pricingVersion: "v1", tariffs: null };
  try {
    vi.stubGlobal("fetch", async () => Response.json({ success: true, data: value }));
    expect(await desktopTariffs()).toEqual(value);
    now += 61000;
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    expect(await desktopTariffs()).toEqual(value);
    vi.stubGlobal("fetch", async () =>
      Response.json({ error: { code: "DESKTOP_TOKEN_INVALID" } }, { status: 401 }),
    );
    await expect(desktopTariffs()).rejects.toThrow("CLOUD_SIGN_IN_REQUIRED");
  } finally {
    clock.mockRestore();
  }
});

it("reports how much of an upload was sent and sends the file unchanged", async () => {
  const data = Buffer.alloc(300_000, 7);
  let received: File | undefined;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const form = await new Request(url, init).formData();
    received = form.get("file") as File;
    return Response.json({ success: true, data: { url: "https://cdn.test/a.png" } });
  });
  const sent: number[] = [];
  const url = await desktopClient().upload(data, "image/png", "a.png", (part) => {
    sent.push(part);
  });
  expect(url).toBe("https://cdn.test/a.png");
  expect(received).toMatchObject({ name: "a.png", type: "image/png" });
  expect(data.equals(Buffer.from(await new Response(received).arrayBuffer()))).toBe(true);
  expect(sent[0]).toBe(0);
  expect(sent.at(-1)).toBeGreaterThanOrEqual(1);
  expect(sent).toEqual([...sent].sort((a, b) => a - b));
});

it("gives up on an upload only when it stops moving", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  let begin = () => {};
  const begun = new Promise<void>((resolve) => {
    begin = resolve;
  });
  try {
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const reader = (init.body as ReadableStream<Uint8Array>).getReader();
      await reader.read();
      begin();
      await new Promise((resolve) => setTimeout(resolve, 50_000));
      await reader.read();
      return new Promise((_, reject) => {
        init.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      });
    });
    let settled = false;
    const upload = desktopClient().upload(Buffer.alloc(300_000), "image/png", "a.png");
    upload.catch(() => {
      settled = true;
    });
    const failed = expect(upload).rejects.toThrow("CLOUD_UNREACHABLE");
    await begun;
    await vi.advanceTimersByTimeAsync(109_000);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(2000);
    await failed;
  } finally {
    vi.useRealTimers();
  }
});

it("reports spending once a model reply has finished", async () => {
  const spent = vi.fn();
  const off = onDesktopBalanceSpent(spent);
  vi.stubGlobal("fetch", async () => new Response("data: hi", { status: 200 }));
  const reply = await desktopClient().llmFetch("https://unused.test", { body: "{}" });
  expect(spent).not.toHaveBeenCalled();
  expect(await reply.text()).toBe("data: hi");
  expect(spent).toHaveBeenCalledOnce();
  const stopped = await desktopClient().llmFetch("https://unused.test", { body: "{}" });
  await stopped.body?.cancel();
  expect(spent).toHaveBeenCalledTimes(2);
  off();
});

it("reports a rejected account to the shell, but not an outage", async () => {
  const rejected = vi.fn();
  const off = onDesktopAccountRejected(rejected);
  const reply = (code: string, status: number) =>
    vi.stubGlobal("fetch", async () => Response.json({ error: { code } }, { status }));
  reply("SERVICE_UNAVAILABLE", 503);
  await expect(desktopClient().status("a")).rejects.toThrow();
  expect(rejected).not.toHaveBeenCalled();
  for (const [code, status] of [
    ["DESKTOP_TOKEN_INVALID", 401],
    ["ACCOUNT_BLOCKED", 403],
  ] as const) {
    reply(code, status);
    await expect(desktopClient().status("a")).rejects.toThrow("CLOUD_SIGN_IN_REQUIRED");
  }
  off();
  expect(rejected).toHaveBeenCalledTimes(2);
});
