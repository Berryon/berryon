import assert from "node:assert/strict";
import test, { afterEach, mock } from "node:test";
import { createPutUpload, sendWithXhr, type UploadTransfer } from "./put-upload";

class FakeRequest {
  static last: FakeRequest;
  opened: string[] = [];
  headers: Record<string, string> = {};
  body: unknown;
  aborted = false;
  status = 0;
  upload: { onprogress?: (event: object) => void; onload?: () => void } = {};
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  onloadend?: () => void;
  constructor() {
    FakeRequest.last = this;
  }
  open(...args: string[]) {
    this.opened = args;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: unknown) {
    this.body = body;
  }
  abort() {
    this.aborted = true;
    this.onabort?.();
    this.onloadend?.();
  }
  respond(status: number) {
    this.status = status;
    this.onload?.();
    this.onloadend?.();
  }
}

const originalXhr = globalThis.XMLHttpRequest;
afterEach(() => {
  globalThis.XMLHttpRequest = originalXhr;
  mock.timers.reset();
});

const body = new Blob(["binary"], { type: "image/png" });
const target = { uploadUrl: "https://direct.test/a", relayUrl: "https://relay.test/a" };
const contentType = "image/png";

function xhr(limits: { stallMs?: number; replyMs?: number } = {}) {
  globalThis.XMLHttpRequest = FakeRequest as never;
  const controller = new AbortController();
  const shares: number[] = [];
  const result = sendWithXhr("https://storage.test/put", body, {
    contentType,
    signal: controller.signal,
    onSent: (share) => shares.push(share),
    ...limits,
  });
  return { controller, shares, result, request: FakeRequest.last };
}

test("the body is PUT with its type and reports the share of bytes sent", async () => {
  const { shares, result, request } = xhr();
  assert.deepEqual(request.opened, ["PUT", "https://storage.test/put"]);
  assert.deepEqual(request.headers, { "Content-Type": contentType });
  assert.equal(request.body, body);
  request.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 });
  request.upload.onprogress?.({ lengthComputable: false, loaded: 2, total: 0 });
  request.upload.onload?.();
  assert.deepEqual(shares, [0.25, 1]);
  request.respond(200);
  assert.deepEqual(await result, { ok: true, status: 200 });
});

test("a refusal resolves as not ok, a lost connection rejects like fetch, a cancel aborts", async () => {
  const refused = xhr();
  refused.request.respond(403);
  assert.deepEqual(await refused.result, { ok: false, status: 403 });
  const offline = xhr();
  offline.request.onerror?.();
  await assert.rejects(offline.result, { name: "TypeError", message: "Failed to fetch" });
  const running = xhr();
  running.controller.abort();
  await assert.rejects(running.result, { name: "AbortError" });
  assert.equal(running.request.aborted, true);
});

test("progress keeps an upload alive and silence ends it", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const { result, request } = xhr({ stallMs: 10_000, replyMs: 20_000 });
  const outcome = assert.rejects(result, { name: "TypeError", message: "Failed to fetch" });
  mock.timers.tick(9_000);
  request.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 });
  mock.timers.tick(9_000);
  request.upload.onload?.();
  mock.timers.tick(19_000);
  assert.equal(request.aborted, false);
  mock.timers.tick(1_000);
  assert.equal(request.aborted, true);
  await outcome;
});

test("repeated progress without new bytes does not hide a stall, and the share stays within one", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const { result, request, shares } = xhr({ stallMs: 10_000 });
  const outcome = assert.rejects(result, { message: "Failed to fetch" });
  request.upload.onprogress?.({ lengthComputable: true, loaded: 6, total: 4 });
  mock.timers.tick(6_000);
  request.upload.onprogress?.({ lengthComputable: true, loaded: 6, total: 4 });
  mock.timers.tick(4_000);
  assert.equal(request.aborted, true);
  assert.deepEqual(shares, [1]);
  await outcome;
});

test("a request that cannot start rejects and leaves nothing running", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  mock.method(FakeRequest.prototype, "send", () => {
    throw new TypeError("blocked");
  });
  const { controller, result, request } = xhr({ stallMs: 10_000 });
  await assert.rejects(result, { message: "blocked" });
  mock.restoreAll();
  mock.timers.tick(10_000);
  controller.abort();
  assert.equal(request.aborted, false);
});

test("a silent relay is reported as stalled and the browser starts over on the main storage", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  globalThis.XMLHttpRequest = FakeRequest as never;
  const reports: UploadTransfer[] = [];
  const put = createPutUpload({
    send: sendWithXhr,
    now: () => 0,
    report: (transfer) => reports.push(transfer),
  });
  const result = put(target, body, { contentType });
  await Promise.resolve();
  const relay = FakeRequest.last;
  assert.equal(relay.opened[1], target.relayUrl);
  mock.timers.tick(10_000);
  while (FakeRequest.last === relay) await Promise.resolve();
  assert.equal(relay.aborted, true);
  assert.equal(FakeRequest.last.opened[1], target.uploadUrl);
  FakeRequest.last.respond(200);
  assert.deepEqual(await result, { ok: true, status: 200 });
  assert.equal(reports[0]?.relayFailure, "stalled");
});

test("being offline does not make the next upload skip the relay", async () => {
  const urls: string[] = [];
  let online = false;
  const put = createPutUpload({
    now: () => 0,
    report: () => undefined,
    send: async (url) => {
      urls.push(new URL(url).hostname);
      if (!online) throw new TypeError("Failed to fetch");
      return { ok: true, status: 200 };
    },
  });
  await assert.rejects(put(target, body, { contentType }), { message: "Failed to fetch" });
  online = true;
  await put(target, body, { contentType });
  assert.deepEqual(urls, ["relay.test", "direct.test", "relay.test"]);
});

test("cancelling the second attempt keeps skipping a broken relay", async () => {
  const urls: string[] = [];
  const controller = new AbortController();
  const put = createPutUpload({
    now: () => 0,
    report: () => undefined,
    send: async (url, _body, { signal }) => {
      urls.push(new URL(url).hostname);
      if (url === target.relayUrl) throw new TypeError("Failed to fetch");
      if (signal) controller.abort();
      signal?.throwIfAborted();
      return { ok: true, status: 200 };
    },
  });
  await assert.rejects(put(target, body, { contentType, signal: controller.signal }));
  await put(target, body, { contentType });
  assert.deepEqual(urls, ["relay.test", "direct.test", "direct.test"]);
});

test("without limits a slow upload is never cut off", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const { result, request } = xhr();
  mock.timers.tick(60 * 60_000);
  assert.equal(request.aborted, false);
  request.respond(200);
  assert.equal((await result).ok, true);
});

function harness(relay: (attempt: number) => Promise<{ ok: boolean; status: number }>) {
  const urls: string[] = [];
  const reports: UploadTransfer[] = [];
  const clock = { now: 0 };
  let attempts = 0;
  const put = createPutUpload({
    now: () => clock.now,
    report: (transfer) => reports.push(transfer),
    send: async (url) => {
      urls.push(new URL(url).hostname);
      clock.now += 100;
      if (url === target.relayUrl) {
        attempts += 1;
        return relay(attempts);
      }
      return { ok: true, status: 200 };
    },
  });
  return { put, putRelayOnly: put.putRelayOnly, urls, reports, clock };
}
const ok = { ok: true, status: 200 };

test("the relay is used first and the main storage is left alone when it works", async () => {
  const { put, urls, reports } = harness(async () => ok);
  assert.deepEqual(await put(target, body, { contentType }), ok);
  assert.deepEqual(urls, ["relay.test"]);
  assert.deepEqual(reports, [
    { kind: "image", bytes: 6, route: "relay", outcome: "ok", durationMs: 100 },
  ]);
});

test("without a relay the upload goes straight to storage and nothing is reported", async () => {
  const { put, urls, reports } = harness(async () => ok);
  await put({ uploadUrl: target.uploadUrl }, body, { contentType });
  assert.deepEqual(urls, ["direct.test"]);
  assert.deepEqual(reports, []);
});

test("a failing relay falls back, restarts progress and is skipped for ten minutes", async () => {
  for (const [relay, relayFailure] of [
    [async () => ({ ok: false, status: 403 }), "status"],
    [async () => Promise.reject(new TypeError("Failed to fetch")), "network"],
  ] as const) {
    const { put, urls, reports, clock } = harness(relay);
    const shares: number[] = [];
    const onSent = (share: number) => shares.push(share);
    assert.equal((await put(target, body, { contentType, onSent })).ok, true);
    assert.deepEqual(shares, [0]);
    assert.equal(reports[0]?.relayFailure, relayFailure);
    assert.equal(reports[0]?.route, "direct");
    await put(target, body, { contentType });
    assert.deepEqual(urls, ["relay.test", "direct.test", "direct.test"]);
    clock.now += 10 * 60_000;
    await put(target, body, { contentType });
    assert.equal(urls.at(-2), "relay.test");
  }
});

test("cancelling during the relay attempt does not start a second upload", async () => {
  const controller = new AbortController();
  const { put, urls, reports } = harness(async () => {
    controller.abort();
    throw new DOMException("Upload aborted", "AbortError");
  });
  await assert.rejects(put(target, body, { contentType, signal: controller.signal }), {
    name: "AbortError",
  });
  assert.deepEqual(urls, ["relay.test"]);
  assert.deepEqual(reports, []);
});

test("only four uploads use the relay at once and a cancelled one leaves the queue", async () => {
  const running: (() => void)[] = [];
  const { put, urls } = harness(
    () => new Promise((resolve) => running.push(() => resolve({ ok: true, status: 200 }))),
  );
  const controller = new AbortController();
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const first = [1, 2, 3, 4].map(() => put(target, body, { contentType }));
  const cancelled = put(target, body, { contentType, signal: controller.signal });
  const last = put(target, body, { contentType });
  await settle();
  assert.equal(urls.length, 4);
  controller.abort();
  await assert.rejects(cancelled, { name: "AbortError" });
  running.shift()?.();
  await settle();
  assert.equal(urls.length, 5);
  for (const finish of running) finish();
  await Promise.all([...first, last]);
});

test("relay-only PUT shares the pause and reports only actual document transfers", async () => {
  const { put, putRelayOnly, urls, reports, clock } = harness(async (attempt) =>
    attempt === 1 ? { ok: false, status: 403 } : ok,
  );
  const pdf = { contentType: "application/pdf" };
  assert.equal(await putRelayOnly(target.relayUrl, body, pdf), false);
  assert.equal(await putRelayOnly(target.relayUrl, body, pdf), false);
  assert.deepEqual(reports, []);
  await put(target, body, { contentType });
  assert.deepEqual(urls, ["relay.test", "direct.test"]);
  clock.now += 600_000;
  assert.equal(await putRelayOnly(target.relayUrl, body, pdf), true);
  assert.deepEqual(reports.at(-1), {
    kind: "document",
    bytes: 6,
    route: "relay",
    outcome: "ok",
    durationMs: 100,
  });
});

test("a cancelled relay-only PUT leaves the shared queue without a transfer", async () => {
  const releases: (() => void)[] = [];
  const { put, putRelayOnly, urls, reports } = harness(
    () => new Promise((resolve) => releases.push(() => resolve(ok))),
  );
  const controller = new AbortController();
  const running = Array.from({ length: 4 }, () => put(target, body, { contentType }));
  const queued = putRelayOnly(target.relayUrl, body, { contentType, signal: controller.signal });
  await new Promise((resolve) => setImmediate(resolve));
  controller.abort();
  await assert.rejects(queued, { name: "AbortError" });
  assert.equal(urls.length, 4);
  assert.deepEqual(reports, []);
  for (const release of releases) release();
  await Promise.all(running);
});

test("a stalled PDF returns false without making or reporting a direct upload", async () => {
  globalThis.XMLHttpRequest = FakeRequest as never;
  mock.timers.enable({ apis: ["setTimeout"] });
  const reports: UploadTransfer[] = [];
  const { putRelayOnly } = createPutUpload({
    send: sendWithXhr,
    now: Date.now,
    report: (r) => reports.push(r),
  });
  const pending = putRelayOnly(target.relayUrl, body, { contentType: "application/pdf" });
  await new Promise((resolve) => setImmediate(resolve));
  mock.timers.tick(10_000);
  assert.equal(await pending, false);
  assert.equal(FakeRequest.last.aborted, true);
  assert.deepEqual(reports, []);
});
