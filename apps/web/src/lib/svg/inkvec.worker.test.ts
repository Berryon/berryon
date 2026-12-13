import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createInkvecWorkerRunner, type InkvecProgress } from "./inkvec.worker";
import { INKVEC_ASSETS, type InkvecRequest } from "./inkvec-options";

type Deps = NonNullable<Parameters<typeof createInkvecWorkerRunner>[0]>;
const request: InkvecRequest = {
  blob: new Blob(["png"]),
  preset: "color",
  transparentBackground: true,
};
const bytes = "test";
const assets = Object.fromEntries(
  Object.keys(INKVEC_ASSETS).map((name) => [
    name,
    { bytes: 4, sha256: createHash("sha256").update(bytes).digest("hex") },
  ]),
) as Deps["assets"];

function setup(overrides: Deps = {}) {
  const calls: string[] = [];
  const progress: InkvecProgress[] = [];
  const cache = new Map<string, Response>();
  const intake = {
    free: () => calls.push("free"),
    traceOnce: () => {
      calls.push("consume");
      return "final-svg";
    },
  };
  const deps: Deps = {
    assets,
    openCache: async () => ({
      match: async (url) => cache.get(String(url))?.clone(),
      put: async (url, response) => {
        cache.set(String(url), response);
      },
    }),
    fetch: async (url) => {
      calls.push(String(url).split("/").at(-1)!);
      return new Response(bytes, { headers: { "Content-Length": "1" } });
    },
    wasm: {
      initSync: ({ module }) => {
        assert.equal(new TextDecoder().decode(module), bytes);
        calls.push("init");
      },
      prepare: (data, options) => {
        assert.equal(new TextDecoder().decode(data), "png");
        const parsed = JSON.parse(options) as Record<string, unknown>;
        assert.equal(parsed.max_dim, 1536);
        assert.equal(parsed.no_background, true);
        return intake;
      },
    },
    ...overrides,
  };
  const runner = createInkvecWorkerRunner(deps);
  return {
    calls,
    cache,
    deps,
    intake,
    progress,
    run: (changes: Partial<InkvecRequest> = {}) =>
      runner({ ...request, ...changes }, (p) => progress.push(p)),
  };
}

test("fetches and caches only inkvec WASM once across traces and streams bounded progress", async () => {
  const { calls, cache, progress, run } = setup();
  const first = await run();
  assert.equal(first.svgText, "final-svg");
  assert.equal(cache.size, 1);
  assert.ok(progress.some((p) => p.stage === "downloading-tracer" && p.receivedBytes === 4));
  for (const p of progress) if ("receivedBytes" in p) assert.ok(p.receivedBytes <= p.totalBytes);
  await run({ preset: "detail" });
  assert.deepEqual(calls, ["inkvec_wasm_bg.wasm", "init", "consume", "consume"]);
});

test("bad digest cannot initialize WASM or populate cache", async () => {
  const { run, calls, cache } = setup({ fetch: async () => new Response("evil") });
  await assert.rejects(run(), /SHA-256/);
  assert.deepEqual(calls, []);
  assert.equal(cache.size, 0);
});

test("revalidates cached bytes and replaces corrupt entries", async () => {
  const { run, deps, cache, calls } = setup();
  await run();
  calls.length = 0;
  await createInkvecWorkerRunner(deps)(request);
  assert.deepEqual(calls, ["init", "consume"]);
  cache.set([...cache.keys()][0], new Response("evil"));
  await createInkvecWorkerRunner(deps)(request);
  assert.deepEqual(calls.slice(-3), ["inkvec_wasm_bg.wasm", "init", "consume"]);
});

test("retries a partial response using Range with storage blocked, even if server ignores it", async () => {
  for (const status of [200, 206]) {
    let attempts = 0;
    const { run } = setup({
      openCache: async () => {
        throw new Error("private");
      },
      fetch: async (_, init) => {
        attempts++;
        if (attempts === 1) return new Response("te");
        assert.equal(new Headers(init?.headers).get("Range"), "bytes=2-");
        return new Response(status === 206 ? "st" : "test", { status });
      },
    });
    await run();
    assert.equal(attempts, 2);
  }
});

test("traceOnce consumes intake on error without double-freeing", async () => {
  const { intake, calls, run } = setup({
    wasm: {
      initSync: () => calls.push("init"),
      prepare: () => {
        calls.push("prepare");
        return intake;
      },
    },
  });
  intake.traceOnce = () => {
    throw new Error("consume");
  };
  await assert.rejects(run(), /consume/);
  assert.deepEqual(calls, ["inkvec_wasm_bg.wasm", "init", "prepare"]);
});

test("bad resumed 206 without Content-Range falls back to a clean full download on attempt 3", async () => {
  let attempts = 0;
  const { run } = setup({
    fetch: async (_, init) => {
      attempts++;
      const range = new Headers(init?.headers).get("Range");
      if (attempts === 1) {
        assert.equal(range, null);
        return new Response("te");
      }
      if (attempts === 2) {
        assert.equal(range, "bytes=2-");
        return new Response("XX", { status: 206 });
      }
      assert.equal(range, null);
      return new Response("test", { status: 200 });
    },
  });
  const result = await run();
  assert.equal(attempts, 3);
  assert.equal(result.svgText, "final-svg");
});

test("monochrome preset snaps gradient stops strictly to #000000 and #ffffff", async () => {
  const { intake, run } = setup();
  intake.traceOnce = () =>
    '<svg><defs><linearGradient id="g0"><stop stop-color="#023232"/><stop stop-color="#fc3232"/></linearGradient></defs><path fill="url(#g0)"/></svg>';
  const result = await run({ preset: "monochrome" });
  assert.match(result.svgText, /stop-color="#000000"/);
  assert.match(result.svgText, /stop-color="#ffffff"/);
  assert.doesNotMatch(result.svgText, /#023232|#fc3232/);
});
