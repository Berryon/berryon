import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { InkvecMessage } from "./inkvec.worker";
import type { InkvecRequest } from "./inkvec-options";

const dom = installDomTestGlobals();
after(() => dom.restore());
const { InkvecClient } = await import("./inkvec-client");
const request: InkvecRequest = {
  blob: new Blob(),
  mimeType: "image/png",
  preset: "color",
  restoreMode: "smart",
  transparentBackground: false,
};
class FakeWorker {
  terminated = false;
  onmessage?: (event: { data: InkvecMessage }) => void;
  postMessage(value: InkvecRequest) {
    assert.equal(value, request);
  }
  terminate() {
    this.terminated = true;
  }
  finish(svgText = '<svg onload="evil()"><path/><script>bad</script></svg>') {
    this.onmessage?.({
      data: {
        type: "result",
        result: { svgText, durationMs: 42, denoiseOutcome: "off", residual: undefined },
      },
    });
  }
}
function setup() {
  const workers: FakeWorker[] = [];
  const client = new InkvecClient(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return worker as unknown as Worker;
  });
  return { client, workers };
}

test("superseded worker aborts and stale messages cannot complete its successor", async () => {
  const { client, workers } = setup();
  const first = client.trace(request);
  const stages: string[] = [];
  const next = client.trace(request, (p) => stages.push(p.stage));
  await assert.rejects(first, { name: "AbortError" });
  assert.equal(workers[0].terminated, true);
  workers[0].finish("invalid");
  workers[1].onmessage?.({ data: { type: "progress", progress: { stage: "tracing" } } });
  workers[1].finish();
  const result = await next;
  assert.deepEqual(stages, ["tracing"]);
  assert.doesNotMatch(result.svgText, /evil|script/);
  assert.equal(result.pathCount, 1);
  assert.equal(result.byteSize, Buffer.byteLength(result.svgText));
  assert.equal(result.durationMs, 42);
  const reused = client.trace(request);
  assert.equal(workers.length, 2);
  client.dispose();
  await assert.rejects(reused, { name: "AbortError" });
  assert.equal(workers[1].terminated, true);
  client.dispose();
});

test("rejects malformed SVG and worker failures, then creates a fresh worker", async () => {
  const { client, workers } = setup();
  const invalid = client.trace(request);
  workers[0].finish("invalid");
  await assert.rejects(invalid);
  const failed = client.trace(request);
  workers[1].onmessage?.({ data: { type: "error" } });
  await assert.rejects(failed);
  assert.ok(workers.every((worker) => worker.terminated));
  const retry = client.trace(request);
  workers[2].finish();
  await retry;
  client.dispose();
  assert.equal(workers[2].terminated, true);
});

test("supports async inline worker factory and terminates orphaned worker if disposed mid-load", async () => {
  let resolveWorker!: (worker: Worker) => void;
  const created: FakeWorker[] = [];
  const client = new InkvecClient(
    () =>
      new Promise<Worker>((resolve) => {
        resolveWorker = resolve;
      }),
  );
  const aborted = client.trace(request);
  client.dispose();
  const orphan = new FakeWorker();
  created.push(orphan);
  resolveWorker(orphan as unknown as Worker);
  await assert.rejects(aborted, { name: "AbortError" });
  await Promise.resolve();
  assert.equal(orphan.terminated, true);
});
