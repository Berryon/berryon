import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createInkvecWorkerRunner, type InkvecProgress } from "./inkvec.worker";
import { INKVEC_ASSETS, type InkvecRequest } from "./inkvec-options";

type Deps = NonNullable<Parameters<typeof createInkvecWorkerRunner>[0]>;
const request: InkvecRequest = {
  blob: new Blob(["png"]),
  mimeType: "image/png",
  preset: "color",
  transparentBackground: true,
  restoreMode: "smart",
};
const bytes = "test";
const assets = Object.fromEntries(
  Object.keys(INKVEC_ASSETS).map((name) => [
    name,
    { bytes: 4, sha256: createHash("sha256").update(bytes).digest("hex") },
  ]),
) as Deps["assets"];

function setup(residual: number | undefined, overrides: Deps = {}) {
  const calls: string[] = [];
  const progress: InkvecProgress[] = [];
  const cache = new Map<string, Response>();
  const intake = {
    trace: () => {
      calls.push("probe");
      return "probe-svg";
    },
    residual: (svg: string) => {
      assert.equal(svg, "probe-svg");
      return residual;
    },
    free: () => calls.push("free"),
    traceOnce: () => {
      calls.push("consume");
      return "final-svg";
    },
    denoiser_input_size: new Uint32Array([16, 32]),
    denoiser_input: () => new Float32Array([3]),
    take_denoiser_output: (data: Float32Array) => {
      assert.deepEqual(data, new Float32Array([4]));
      calls.push("take");
    },
  };
  const deps: Deps = {
    assets,
    hasWebGpu: true,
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
      denoiser_threshold: () => 0.5,
    },
    importOrt: async (url) => {
      assert.match(url, /^blob:/);
      const wasm: {
        numThreads?: number;
        wasmBinary?: ArrayBuffer;
        wasmPaths?: { mjs: string; wasm: string };
      } = {};
      return {
        env: { wasm },
        Tensor: class {
          constructor(
            type: string,
            public data: Float32Array,
            dims: number[],
          ) {
            assert.equal(type, "float32");
            assert.deepEqual(dims, [1, 3, 32, 16]);
          }
          dispose() {
            calls.push("release-input");
          }
        },
        InferenceSession: {
          create: async (model, { executionProviders }) => {
            assert.equal(new TextDecoder().decode(model), bytes);
            assert.equal(wasm.numThreads, 1);
            assert.equal(new TextDecoder().decode(wasm.wasmBinary), bytes);
            assert.match(wasm.wasmPaths!.mjs, /^blob:/);
            calls.push(executionProviders.join(","));
            if (executionProviders[0] === "webgpu") throw new Error("GPU");
            return {
              inputNames: ["x"],
              outputNames: ["y"],
              run: async (feeds) => {
                assert.equal(feeds.x.data[0], 3);
                return {
                  y: {
                    data: new Float32Array([4]),
                    dispose: () => {
                      calls.push("release-output");
                    },
                  },
                };
              },
            };
          },
        },
      };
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

test("smart PNG and disabled JPEG never load the restorer or probe; reuse initialized WASM", async () => {
  const { calls, run } = setup(1);
  assert.equal((await run()).denoiseOutcome, "skipped-clean");
  assert.equal((await run({ mimeType: "image/jpeg", restoreMode: "off" })).denoiseOutcome, "off");
  assert.deepEqual(calls, ["inkvec_wasm_bg.wasm", "init", "consume", "consume"]);
});

test("a clean, threshold or unavailable residual keeps the probe and frees intake", async () => {
  for (const residual of [0.1, 0.5, undefined, Number.NaN]) {
    const { calls, run } = setup(residual);
    const result = await run({ mimeType: "image/webp" });
    assert.equal(result.svgText, "probe-svg");
    assert.equal(result.denoiseOutcome, "skipped-clean");
    assert.deepEqual(calls, ["inkvec_wasm_bg.wasm", "init", "probe", "free"]);
  }
});

test("damaged JPEG restores with GPU fallback, streams bounded progress, and reuses the session", async () => {
  const { calls, run, cache, progress } = setup(0.7);
  const result = await run({ mimeType: "image/jpeg" });
  assert.equal(result.svgText, "final-svg");
  assert.equal(result.residual, 0.7);
  assert.equal(result.denoiseOutcome, "restored");
  assert.equal(cache.size, 5);
  assert.deepEqual(calls.slice(-6), [
    "webgpu,wasm",
    "wasm",
    "take",
    "release-input",
    "release-output",
    "consume",
  ]);
  assert.ok(progress.some((p) => p.stage === "downloading-denoiser" && p.receivedBytes === 16));
  for (const p of progress) if ("receivedBytes" in p) assert.ok(p.receivedBytes <= p.totalBytes);
  calls.length = 0;
  await run({ restoreMode: "on" });
  assert.deepEqual(calls, ["take", "release-input", "release-output", "consume"]);
});

test("forced PNG skips the probe and selects only WASM without WebGPU", async () => {
  const { calls, run } = setup(0, { hasWebGpu: false });
  assert.equal((await run({ restoreMode: "on" })).denoiseOutcome, "restored");
  assert.ok(!calls.includes("probe") && !calls.includes("webgpu,wasm"));
  assert.ok(calls.includes("take"));
});

test("bad digest cannot initialize WASM or populate cache", async () => {
  const { run, calls, cache } = setup(0, { fetch: async () => new Response("evil") });
  await assert.rejects(run(), /SHA-256/);
  assert.deepEqual(calls, []);
  assert.equal(cache.size, 0);
});

test("revalidates cached bytes and replaces corrupt entries", async () => {
  const { run, deps, cache, calls } = setup(0);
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
    const { run } = setup(0, {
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

test("tampered ORT script cannot be executed or cached; failed restore releases intake", async () => {
  const { calls, run, cache } = setup(1, {
    fetch: async (url) => new Response(String(url).endsWith(".mjs") ? "evil" : bytes),
  });
  await assert.rejects(run({ restoreMode: "on" }), /SHA-256/);
  assert.equal(cache.size, 1);
  assert.deepEqual(calls, ["init", "free"]);
});

test("errors free only unconsumed intakes", async () => {
  const { intake, calls, run } = setup(1);
  intake.trace = () => {
    throw new Error("probe");
  };
  await assert.rejects(run({ mimeType: "image/jpeg" }), /probe/);
  intake.traceOnce = () => {
    throw new Error("consume");
  };
  await assert.rejects(run(), /consume/);
  assert.deepEqual(calls, ["inkvec_wasm_bg.wasm", "init", "free"]);
});

test("bad resumed 206 without Content-Range falls back to a clean full download on attempt 3", async () => {
  let attempts = 0;
  const { run } = setup(0, {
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
  const { intake, run } = setup(0);
  intake.traceOnce = () =>
    '<svg><defs><linearGradient id="g0"><stop stop-color="#023232"/><stop stop-color="#fc3232"/></linearGradient></defs><path fill="url(#g0)"/></svg>';
  const result = await run({ preset: "monochrome" });
  assert.match(result.svgText, /stop-color="#000000"/);
  assert.match(result.svgText, /stop-color="#ffffff"/);
  assert.doesNotMatch(result.svgText, /#023232|#fc3232/);
});
