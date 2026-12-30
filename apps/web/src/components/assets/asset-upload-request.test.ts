import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { putAssetFile } from "./asset-upload-request";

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

const original = globalThis.XMLHttpRequest;
afterEach(() => {
  globalThis.XMLHttpRequest = original;
});

function put() {
  globalThis.XMLHttpRequest = FakeRequest as never;
  const controller = new AbortController();
  const file = new File(["binary"], "clip.mp4", { type: "video/mp4" });
  const shares: number[] = [];
  const result = putAssetFile("https://storage.test/put", file, {
    signal: controller.signal,
    onSent: (share) => shares.push(share),
  });
  return { controller, file, shares, result, request: FakeRequest.last };
}

test("the file is PUT with its type and reports the share of bytes sent", async () => {
  const { file, shares, result, request } = put();
  assert.deepEqual(request.opened, ["PUT", "https://storage.test/put"]);
  assert.deepEqual(request.headers, { "Content-Type": "video/mp4" });
  assert.equal(request.body, file);
  request.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 });
  request.upload.onprogress?.({ lengthComputable: false, loaded: 2, total: 0 });
  request.upload.onload?.();
  assert.deepEqual(shares, [0.25, 1]);
  request.respond(200);
  assert.deepEqual(await result, { ok: true });
});

test("a refused upload resolves as not ok and a lost connection rejects like fetch", async () => {
  const refused = put();
  refused.request.respond(403);
  assert.deepEqual(await refused.result, { ok: false });
  const offline = put();
  offline.request.onerror?.();
  await assert.rejects(offline.result, { name: "TypeError", message: "Failed to fetch" });
});

test("the signal aborts a running request, but not a finished one", async () => {
  const running = put();
  running.controller.abort();
  assert.equal(running.request.aborted, true);
  await assert.rejects(running.result, { name: "AbortError" });
  const finished = put();
  finished.request.respond(200);
  await finished.result;
  finished.controller.abort();
  assert.equal(finished.request.aborted, false);
});
