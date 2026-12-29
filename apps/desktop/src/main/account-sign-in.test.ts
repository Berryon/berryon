import http from "node:http";
import net, { type AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type FakeCloud, nodeFetch, startFakeCloud } from "../test/fake-cloud";
import { createAccountClient } from "./account-client";
import { connectAccount } from "./account-sign-in";

let cloud: FakeCloud;
beforeEach(async () => {
  cloud = await startFakeCloud();
});
afterEach(async () => {
  await cloud.close();
});

function begin(overrides: Partial<Parameters<typeof connectAccount>[0]> = {}) {
  const controller = new AbortController();
  const discard = vi.fn();
  const client = createAccountClient({
    apiOrigin: cloud.origin,
    appVersion: "1.2.3",
    fetch: nodeFetch,
  });
  const opened = Promise.withResolvers<string>();
  const result = connectAccount({
    webOrigin: cloud.origin,
    deviceName: "Test & Mac",
    platform: "darwin",
    locale: "en",
    signal: controller.signal,
    openExternal: async (url) => opened.resolve(url),
    exchange: client.exchange,
    discard,
    ...overrides,
  });
  return { controller, discard, result, opened: opened.promise };
}

const refused = (url: string) => expect(fetch(url)).rejects.toThrow();

it("exchanges the approved code with PKCE and rejects a replayed callback", async () => {
  const { opened, result } = begin();
  const url = await opened;
  const query = new URL(url).searchParams;
  expect(new URL(url).pathname).toBe("/desktop/connect");
  expect([...query.keys()]).toEqual(["port", "state", "challenge", "device", "platform"]);
  expect(query.get("device")).toBe("Test & Mac");
  expect(Number(query.get("port"))).toBeGreaterThanOrEqual(1024);

  const callback = cloud.approve(url);
  const page = await fetch(callback);
  expect(page.status).toBe(200);
  expect(page.headers.get("content-security-policy")).toContain("default-src 'none'");
  expect(await page.text()).toContain("return to Berryon");
  const outcome = await result;
  expect(outcome).toMatchObject({ ok: true, value: { user: { id: "user-a" } } });
  expect(cloud.requests[0]?.headers["x-berryon-desktop-version"]).toBe("1.2.3");
  await refused(callback);
  expect(cloud.requests).toHaveLength(1);
});

it("accepts a code once while its exchange is still running", async () => {
  const { opened, result } = begin();
  const callback = cloud.approve(await opened);
  const release = cloud.hold();
  const first = fetch(callback);
  await vi.waitFor(() => expect(cloud.requests).toHaveLength(1));
  expect((await fetch(callback)).status).toBe(400);
  release();
  expect((await first).status).toBe(200);
  expect(await result).toMatchObject({ ok: true });
  expect(cloud.requests).toHaveLength(1);
});

it("ignores a wrong state without ending the attempt and never reflects input", async () => {
  const { opened, result } = begin({ locale: "zh" });
  const callback = new URL(cloud.approve(await opened));
  const forged = new URL(callback);
  forged.searchParams.set("state", "<script>bad</script>");
  const rejected = await fetch(forged);
  expect(rejected.status).toBe(400);
  const page = await rejected.text();
  expect(page).toContain('lang="zh"');
  expect(page).not.toContain("bad");
  forged.search = "?error=denied&state=wrong";
  expect((await fetch(forged)).status).toBe(400);
  expect((await fetch(new URL("/", callback))).status).toBe(404);
  expect((await fetch(callback, { method: "POST" })).status).toBe(404);
  const rebound = await new Promise<number | undefined>((resolve) =>
    http.get(callback, { headers: { Host: "evil.example" } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    }),
  );
  expect(rebound).toBe(404);
  expect(cloud.requests).toHaveLength(0);
  await fetch(callback);
  expect(await result).toMatchObject({ ok: true });
});

it("reports denial, refusal, an outdated client and a server failure", async () => {
  const denied = begin();
  await fetch(cloud.deny(await denied.opened));
  expect(await denied.result).toEqual({ ok: false, error: "denied" });

  for (const [status, error] of [
    [400, "denied"],
    [426, "client_outdated"],
    [429, "network"],
    [503, "network"],
  ] as const) {
    cloud.failure = { status };
    const { opened, result } = begin();
    const page = await fetch(cloud.approve(await opened));
    expect(await page.text()).toContain("try again");
    expect(await result).toEqual({ ok: false, error });
  }
});

it("times out, closes the listener and can be cancelled", async () => {
  const expired = begin({ timeoutMs: 100 });
  const url = await expired.opened;
  expect(await expired.result).toEqual({ ok: false, error: "timeout" });
  await refused(cloud.approve(url));

  const cancelled = begin();
  const callback = cloud.approve(await cancelled.opened);
  cancelled.controller.abort();
  expect(await cancelled.result).toEqual({ ok: false, error: null });
  await refused(callback);
});

it("discards a token that arrives after cancellation", async () => {
  const grant = { token: "late", user: { id: "u", email: "e", name: null, image: null } };
  const exchange = Promise.withResolvers<{ ok: true; value: typeof grant }>();
  const started = vi.fn(() => exchange.promise);
  const { controller, discard, opened, result } = begin({ exchange: started });
  const page = fetch(cloud.approve(await opened));
  await vi.waitFor(() => expect(started).toHaveBeenCalled());
  controller.abort();
  expect(await result).toEqual({ ok: false, error: null });
  exchange.resolve({ ok: true, value: grant });
  expect(await (await page).text()).toContain("did not finish");
  expect(discard).toHaveBeenCalledWith(grant);
});

it("moves to another port when one is in use and gives up when none is free", async () => {
  const blocker = net.createServer();
  await new Promise<void>((resolve) => blocker.listen(0, "127.0.0.1", resolve));
  const busy = (blocker.address() as AddressInfo).port;
  const pickPort = vi.fn(() => 0).mockReturnValueOnce(busy);
  const { opened, result, controller } = begin({ pickPort });
  expect(new URL(await opened).searchParams.get("port")).not.toBe(String(busy));
  expect(pickPort).toHaveBeenCalledTimes(2);
  controller.abort();
  await result;
  expect(await begin({ pickPort: () => busy }).result).toEqual({ ok: false, error: "network" });
  await new Promise((resolve) => blocker.close(resolve));
});

it("fails when the browser cannot be opened", async () => {
  const { result } = begin({ openExternal: () => Promise.reject(new Error("no browser")) });
  expect(await result).toEqual({ ok: false, error: "network" });
});
