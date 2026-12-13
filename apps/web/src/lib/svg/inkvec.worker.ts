import {
  buildInkvecOptions,
  enforceMonochromeSvg,
  INKVEC_ASSETS,
  INKVEC_VENDOR_BASE_URL,
  type InkvecRequest,
  resolveDenoiserPolicy,
} from "./inkvec-options";
import * as inkvec from "./vendor/inkvec_wasm.js";

type AssetName = keyof typeof INKVEC_ASSETS;
type Manifest = Record<AssetName, { bytes: number; sha256: string }>;
export type InkvecProgress =
  | {
      stage: "downloading-tracer" | "downloading-denoiser";
      receivedBytes: number;
      totalBytes: number;
    }
  | { stage: "tracing" | "restoring" | "checking" };
export interface InkvecTrace {
  svgText: string;
  denoiseOutcome: "skipped-clean" | "off" | "restored";
  residual: number | undefined;
  durationMs: number;
}
export type InkvecMessage =
  | { type: "progress"; progress: InkvecProgress }
  | { type: "result"; result: InkvecTrace }
  | { type: "error" };
type Report = (progress: InkvecProgress) => void;
type Intake = Pick<
  inkvec.Intake,
  | "trace"
  | "traceOnce"
  | "residual"
  | "free"
  | "denoiser_input_size"
  | "denoiser_input"
  | "take_denoiser_output"
>;

interface Tensor {
  data: Float32Array;
  dispose?: () => void;
}
interface Session {
  inputNames: string[];
  outputNames: string[];
  run(feeds: Record<string, Tensor>): Promise<Record<string, Tensor>>;
}
interface Ort {
  env: {
    wasm: {
      wasmBinary?: ArrayBuffer;
      wasmPaths?: { mjs: string; wasm: string };
      numThreads?: number;
    };
  };
  InferenceSession: {
    create(model: Uint8Array, options: { executionProviders: string[] }): Promise<Session>;
  };
  Tensor: new (type: "float32", data: Float32Array, dims: number[]) => Tensor;
}
interface Dependencies {
  assets?: Manifest;
  fetch?: typeof fetch;
  openCache?: () => Promise<Pick<Cache, "match" | "put">>;
  wasm?: {
    initSync: (options: { module: ArrayBuffer }) => void;
    prepare: (bytes: Uint8Array, options: string) => Intake;
    denoiser_threshold: () => number;
  };
  importOrt?: (url: string) => Promise<Ort>;
  hasWebGpu?: boolean;
}

const assetUrl = (name: AssetName) => `${INKVEC_VENDOR_BASE_URL}/${name}`;

async function valid(bytes: ArrayBuffer, asset: Manifest[AssetName]) {
  if (bytes.byteLength !== asset.bytes) return false;
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") === asset.sha256;
}

async function fetchWithCacheAndProgress(
  name: AssetName,
  deps: Dependencies,
  progress: (loadedBytes: number) => void,
) {
  const url = assetUrl(name);
  const asset = (deps.assets ?? INKVEC_ASSETS)[name];
  let cache: Pick<Cache, "match" | "put"> | undefined;
  try {
    cache = await (deps.openCache?.() ?? caches.open("berryon-inkvec-v0.3.1"));
    const hit = await cache.match(url);
    if (hit) {
      const bytes = await hit.arrayBuffer();
      if (await valid(bytes, asset)) {
        progress(asset.bytes);
        return bytes;
      }
    }
  } catch {
    // Storage may be unavailable in private windows.
  }

  // Fetch decodes compressed bodies. Use the pinned decoded size, not Content-Length.
  const bytes = new Uint8Array(asset.bytes);
  let loaded = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    const resume = attempt === 1 && loaded > 0 && loaded < asset.bytes;
    if (!resume) loaded = 0;
    try {
      const response = await (deps.fetch ?? fetch)(
        url,
        resume ? { headers: { Range: `bytes=${loaded}-` } } : undefined,
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (response.status === 206) {
        const range = response.headers.get("Content-Range");
        if (range && !range.startsWith(`bytes ${loaded}-`)) throw new Error("INVALID_RANGE");
      } else loaded = 0;
      const reader = response.body?.getReader();
      if (!reader) throw new Error("EMPTY_RESPONSE");
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (loaded + value.length > asset.bytes) {
            await reader.cancel();
            throw new Error("OVERSIZED_ASSET");
          }
          bytes.set(value, loaded);
          loaded += value.length;
          progress(Math.min(loaded, asset.bytes));
        }
      } finally {
        reader.releaseLock();
      }
      if (loaded !== asset.bytes) throw new Error("TRUNCATED_ASSET");
      if (!(await valid(bytes.buffer, asset))) {
        loaded = 0;
        throw new Error(`SHA-256: ${name}`);
      }
      break;
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
  try {
    await cache?.put(url, new Response(bytes));
  } catch {
    // Quota failures do not prevent a verified in-memory run.
  }
  return bytes.buffer;
}

const denoiserFiles = [
  "ort.webgpu.min.mjs",
  "ort-wasm-simd-threaded.asyncify.mjs",
  "ort-wasm-simd-threaded.asyncify.wasm",
  "restorer.onnx",
] as const;
const moduleUrl = (bytes: ArrayBuffer) =>
  URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));

async function loadRestorer(deps: Dependencies, report: Report) {
  const assets = deps.assets ?? INKVEC_ASSETS;
  const totalBytes = denoiserFiles.reduce((sum, name) => sum + assets[name].bytes, 0);
  let completed = 0;
  const progress = (loaded: number) =>
    report({ stage: "downloading-denoiser", receivedBytes: completed + loaded, totalBytes });
  progress(0);
  const files: ArrayBuffer[] = [];
  for (const name of denoiserFiles) {
    files.push(await fetchWithCacheAndProgress(name, deps, progress));
    completed += assets[name].bytes;
  }
  const [entry, glue, wasmBinary, model] = files;
  // Import the exact verified bytes. Importing the CDN URL again would bypass the hash check.
  const entryUrl = moduleUrl(entry);
  const glueUrl = moduleUrl(glue);
  try {
    report({ stage: "restoring" });
    const ort: Ort = await (deps.importOrt?.(entryUrl) ?? import(/* @vite-ignore */ entryUrl));
    const config = ort.env.wasm;
    config.numThreads = 1;
    config.wasmBinary = wasmBinary;
    config.wasmPaths = { mjs: glueUrl, wasm: assetUrl(denoiserFiles[2]) };
    const create = (executionProviders: string[]) =>
      ort.InferenceSession.create(new Uint8Array(model), { executionProviders });
    const gpu = deps.hasWebGpu ?? Boolean(globalThis.navigator && "gpu" in navigator);
    const session = await (gpu
      ? create(["webgpu", "wasm"]).catch(() => create(["wasm"]))
      : create(["wasm"]));
    return { session, Tensor: ort.Tensor };
  } catch (error) {
    // Keep glueUrl alive across worker runs when init succeeds; revoke only on error.
    URL.revokeObjectURL(glueUrl);
    throw error;
  } finally {
    URL.revokeObjectURL(entryUrl);
  }
}

async function binarizeBlobForMonochrome(blob: Blob): Promise<Blob> {
  if (typeof createImageBitmap !== "function" || typeof OffscreenCanvas === "undefined") {
    return blob;
  }
  try {
    const bitmap = await createImageBitmap(blob);
    try {
      const w = bitmap.width;
      const h = bitmap.height;
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext("2d");
      if (!ctx) return blob;
      ctx.drawImage(bitmap, 0, 0);
      const img = ctx.getImageData(0, 0, w, h);
      const data = img.data;
      const hist = new Uint32Array(256);
      const lumas = new Uint8Array(w * h);
      let opaqueCount = 0;
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const y = Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
        lumas[p] = y;
        if (data[i + 3] >= 128) {
          hist[y]++;
          opaqueCount++;
        }
      }
      let threshold = 128;
      if (opaqueCount > 0) {
        let sum = 0;
        for (let t = 0; t < 256; t++) sum += t * hist[t];
        let sumB = 0;
        let wB = 0;
        let bestVar = -1;
        for (let t = 0; t < 256; t++) {
          wB += hist[t];
          if (wB === 0) continue;
          const wF = opaqueCount - wB;
          if (wF === 0) break;
          sumB += t * hist[t];
          const diff = sumB / wB - (sum - sumB) / wF;
          const between = wB * wF * diff * diff;
          if (between > bestVar) {
            bestVar = between;
            threshold = t;
          }
        }
      }
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const v = lumas[p] <= threshold ? 0 : 255;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
      }
      ctx.putImageData(img, 0, 0);
      return await canvas.convertToBlob({ type: "image/png" });
    } finally {
      bitmap.close();
    }
  } catch {
    return blob;
  }
}

async function restore(
  intake: Intake,
  { session, Tensor }: Awaited<ReturnType<typeof loadRestorer>>,
) {
  const [w, h] = intake.denoiser_input_size;
  const input = new Tensor("float32", intake.denoiser_input(), [1, 3, h, w]);
  let outputs: Record<string, Tensor> | undefined;
  try {
    outputs = await session.run({ [session.inputNames[0]]: input });
    intake.take_denoiser_output(outputs[session.outputNames[0]].data);
  } finally {
    input.dispose?.();
    if (outputs) for (const tensor of Object.values(outputs)) tensor.dispose?.();
  }
}

export function createInkvecWorkerRunner(deps: Dependencies = {}) {
  const wasm = deps.wasm ?? inkvec;
  let initialized = false;
  let restorer: Awaited<ReturnType<typeof loadRestorer>> | undefined;
  return async (request: InkvecRequest, report: Report = () => {}): Promise<InkvecTrace> => {
    const start = performance.now();
    if (!initialized) {
      const name = "inkvec_wasm_bg.wasm";
      const totalBytes = (deps.assets ?? INKVEC_ASSETS)[name].bytes;
      const progress = (receivedBytes: number) =>
        report({ stage: "downloading-tracer", receivedBytes, totalBytes });
      progress(0);
      const module = await fetchWithCacheAndProgress(name, deps, progress);
      wasm.initSync({ module });
      initialized = true;
    }
    const policy = resolveDenoiserPolicy(request);
    report({ stage: policy === "if-residual" ? "checking" : "tracing" });
    const inputBlob =
      request.preset === "monochrome" && policy === "never"
        ? await binarizeBlobForMonochrome(request.blob)
        : request.blob;
    const intake = wasm.prepare(
      new Uint8Array(await inputBlob.arrayBuffer()),
      JSON.stringify(buildInkvecOptions(request)),
    );
    let consumed = false;
    let residual: number | undefined;
    const result = (svgText: string, denoiseOutcome: InkvecTrace["denoiseOutcome"]) => ({
      svgText: request.preset === "monochrome" ? enforceMonochromeSvg(svgText) : svgText,
      denoiseOutcome,
      residual,
      durationMs: performance.now() - start,
    });
    try {
      if (policy === "if-residual") {
        const probe = intake.trace();
        residual = intake.residual(probe);
        if (!(typeof residual === "number" && residual > wasm.denoiser_threshold()))
          return result(probe, "skipped-clean");
      }
      if (policy !== "never") {
        if (!restorer) restorer = await loadRestorer(deps, report);
        else report({ stage: "restoring" });
        await restore(intake, restorer);
        report({ stage: "tracing" });
      }
      // traceOnce moves ownership into Rust even if the trace itself throws.
      consumed = true;
      return result(
        intake.traceOnce(),
        policy !== "never" ? "restored" : request.restoreMode === "smart" ? "skipped-clean" : "off",
      );
    } finally {
      if (!consumed) intake.free();
    }
  };
}

if (typeof self !== "undefined" && typeof document === "undefined" && "postMessage" in self) {
  const run = createInkvecWorkerRunner();
  const send = (message: InkvecMessage) => self.postMessage(message);
  self.onmessage = ({ data }: MessageEvent<InkvecRequest>) => {
    void run(data, (progress) => send({ type: "progress", progress })).then(
      (result) => send({ type: "result", result }),
      () => send({ type: "error" }),
    );
  };
}
