import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
    if (url.endsWith("/media/relay")) return new Response(null, { status: 404 });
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
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.endsWith("/media/relay")) return Response.json({ success: true, data: {} });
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

describe("desktop media relay", () => {
  const base = "https://cloud.test/api/_cloud/desktop/media";
  const prepare = `${base}/relay`;
  const confirm = `${prepare}/confirm`;
  const relayUrl = "https://storage.test/input?signature=signed";
  const uploadId = "id";
  const name = "file.png";
  const type = "image/png";
  const data = Buffer.alloc(135_123, 7);
  const url = "https://cdn.test/media";
  const success = (data: unknown) => Response.json({ success: true, data });
  const failure = (status: number, code: string) => Response.json({ error: { code } }, { status });
  let now = Date.now();
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    now += 2_000_000;
    vi.setSystemTime(now);
  });
  afterEach(() => vi.useRealTimers());

  function upload(signal?: AbortSignal) {
    const sent: number[] = [];
    const result = desktopClient("a", signal).upload(data, type, name, (part) => sent.push(part));
    return { sent, result };
  }
  function network(
    overrides: Record<string, (init: RequestInit) => Response | Promise<Response>> = {},
  ) {
    const requests: string[] = [];
    const headers: Headers[] = [];
    const bodies: unknown[] = [];
    const send = vi.fn(async (route: string, init: RequestInit) => {
      requests.push(route);
      headers.push(new Headers(init.headers));
      if (overrides[route]) return overrides[route](init);
      const request = new Request(route, init);
      if (route === relayUrl) {
        bodies.push(Buffer.from(await request.arrayBuffer()));
        return new Response(null, { status: 200 });
      }
      if (route === base) {
        const file = (await request.formData()).get("file") as File;
        bodies.push(Buffer.from(await file.arrayBuffer()));
        return success({ url: `${url}/direct` });
      }
      bodies.push(await request.json());
      return success(route === prepare ? { relayUrl, uploadId } : { url });
    });
    vi.stubGlobal("fetch", send);
    return { requests, headers, bodies, send };
  }

  it("streams only the signed bytes to HTTPS and authenticates only the two Cloud requests", async () => {
    const { requests, headers, bodies, send } = network();
    const { result, sent } = upload();
    expect(await result).toBe(url);
    expect(requests).toEqual([prepare, relayUrl, confirm]);
    expect(bodies).toEqual([{ name, type, size: data.length }, data, { name, type, uploadId }]);
    for (const index of [0, 2]) {
      expect(headers[index].get("authorization")).toBe("Bearer secret");
      expect(headers[index].get("x-berryon-desktop-version")).toBe("1");
    }
    expect(Object.fromEntries(headers[1])).toEqual({
      "content-length": String(data.length),
      "content-type": type,
    });
    expect(send.mock.calls[1][1]).toMatchObject({
      method: "PUT",
      redirect: "error",
      credentials: "omit",
      duplex: "half",
    });
    expect(sent).toEqual([0, 65536 / data.length, 131072 / data.length, 1]);
  });

  it.each([
    ["old Cloud", () => new Response(null, { status: 404 })],
    ["disabled", () => success({})],
    ["missing ID", () => success({ relayUrl })],
    ["invalid envelope", () => new Response("not JSON")],
    ["network", () => Promise.reject(new Error("lost"))],
    ["balance on preparation", () => failure(402, "INSUFFICIENT_BALANCE")],
    ["insecure target", () => success({ relayUrl: "http://storage.test/input", uploadId })],
    ["credentials in URL", () => success({ relayUrl: "https://a:b@storage.test", uploadId })],
  ] as const)("keeps multipart for %s", async (_reason, reply) => {
    const { requests, bodies } = network({ [prepare]: reply });
    expect(await upload().result).toBe(`${url}/direct`);
    expect(requests).toEqual([prepare, base]);
    expect(bodies).toEqual([data]);
  });

  it.each([
    ["missing", () => failure(400, "UPLOAD_MISSING")],
    ["invalid URL", () => success({ url: "http://bad.test" })],
    ["outage", () => failure(503, "UNAVAILABLE")],
    ["lost response", () => Promise.reject(new Error("lost"))],
  ] as const)(
    "restarts progress and falls back exactly once on %s confirmation",
    async (_reason, reply) => {
      const { requests, bodies } = network({ [confirm]: reply });
      const { result, sent } = upload();
      expect(await result).toBe(`${url}/direct`);
      expect(requests).toEqual([prepare, relayUrl, confirm, base]);
      expect(bodies.slice(1)).toEqual([data, data]);
      expect(sent[sent.indexOf(1) + 1]).toBe(0);
      expect(sent.at(-1)).toBe(1);
      await upload().result;
      expect(requests[4]).toBe(prepare);
    },
  );

  it.each([
    [prepare, 401, "DESKTOP_TOKEN_INVALID", "CLOUD_SIGN_IN_REQUIRED"],
    [confirm, 403, "ACCOUNT_BLOCKED", "CLOUD_SIGN_IN_REQUIRED"],
    [confirm, 402, "INSUFFICIENT_BALANCE", "CLOUD_BALANCE_EMPTY"],
    [confirm, 429, "DESKTOP_STORAGE_FULL", "DESKTOP_STORAGE_FULL"],
    [confirm, 400, "GENERATION_INPUT_REUPLOAD_REQUIRED", "GENERATION_INPUT_REUPLOAD_REQUIRED"],
    [confirm, 415, "UNSUPPORTED_FILE_TYPE", "UNSUPPORTED_FILE_TYPE"],
  ] as const)("propagates %s %i %s without fallback", async (route, status, code, expected) => {
    const { requests } = network({ [route]: () => failure(status, code) });
    await expect(upload().result).rejects.toMatchObject({ code: expected });
    expect(requests).toEqual(route === prepare ? [prepare] : [prepare, relayUrl, confirm]);
  });

  it.each([prepare, relayUrl, confirm])(
    "cancels at %s without fallback or pause",
    async (route) => {
      const controller = new AbortController();
      const { requests } = network({
        [route]: async (init) => {
          const aborted = new Promise<Response>((_, reject) =>
            init.signal?.addEventListener("abort", () => reject(new Error("aborted"))),
          );
          controller.abort();
          return aborted;
        },
      });
      await expect(upload(controller.signal).result).rejects.toMatchObject({ name: "AbortError" });
      expect(requests.at(-1)).toBe(route);
      expect(requests).not.toContain(base);
      network();
      expect(await upload().result).toBe(url);
    },
  );

  it.each(["refused", "offline", "stalled"])(
    "skips relay across clients for ten minutes after %s PUT",
    async (reason) => {
      const { requests } = network({
        [relayUrl]: async (init) => {
          const reader = (init.body as ReadableStream).getReader();
          await reader.read();
          if (reason === "refused") return new Response(null, { status: 403 });
          if (reason === "offline") throw new Error("offline");
          await new Promise((resolve) => setTimeout(resolve, 9000));
          await reader.read();
          return new Promise<Response>((_, reject) =>
            init.signal?.addEventListener("abort", () => reject(new Error("stalled"))),
          );
        },
      });
      const { result, sent } = upload();
      if (reason === "stalled") {
        await vi.advanceTimersByTimeAsync(18_999);
        expect(requests).toEqual([prepare, relayUrl]);
        await vi.advanceTimersByTimeAsync(1);
      }
      expect(await result).toBe(`${url}/direct`);
      expect(requests).toEqual([prepare, relayUrl, base]);
      expect(sent.filter((x) => x === 0)).toHaveLength(2);
      await vi.advanceTimersByTimeAsync(599_999);
      expect(await upload().result).toBe(`${url}/direct`);
      expect(requests).toEqual([prepare, relayUrl, base, base]);
      await vi.advanceTimersByTimeAsync(1);
      network();
      expect(await upload().result).toBe(url);
    },
  );

  it("uses the relay again once the network is back", async () => {
    const offline = () => Promise.reject(new TypeError("offline"));
    const { requests } = network({ [relayUrl]: offline, [base]: offline });
    await expect(upload().result).rejects.toMatchObject({ code: "CLOUD_UNREACHABLE" });
    expect(requests).toEqual([prepare, relayUrl, base]);
    network();
    expect(await upload().result).toBe(url);
  });

  it("waits for a slow confirmation instead of sending the file again", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const { requests } = network({
      [confirm]: async () => {
        expect(timeout).toHaveBeenLastCalledWith(120_000);
        return success({ url });
      },
    });
    expect(await upload().result).toBe(url);
    expect(requests).toEqual([prepare, relayUrl, confirm]);
    timeout.mockRestore();
  });
});
