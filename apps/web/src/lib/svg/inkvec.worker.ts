import { applyExifOrientationToSvg, readExifOrientation } from "./inkvec-exif";
import {
  buildInkvecOptions,
  enforceMonochromeSvg,
  INKVEC_ASSETS,
  INKVEC_VENDOR_BASE_URL,
  type InkvecRequest,
  resolveInkvecAssetUrl,
} from "./inkvec-options";
import * as inkvec from "./vendor/inkvec_wasm.js";

type AssetName = keyof typeof INKVEC_ASSETS;
type Manifest = Record<AssetName, { bytes: number; sha256: string }>;
export type InkvecProgress =
  | { stage: "downloading-tracer"; receivedBytes: number; totalBytes: number }
  | { stage: "tracing" };
export interface InkvecTrace {
  svgText: string;
  durationMs: number;
}
export type InkvecMessage =
  | { type: "progress"; progress: InkvecProgress }
  | { type: "result"; result: InkvecTrace }
  | { type: "error" };
type Report = (progress: InkvecProgress) => void;
type Intake = Pick<inkvec.Intake, "traceOnce" | "free">;

interface Dependencies {
  assets?: Manifest;
  fetch?: typeof fetch;
  openCache?: () => Promise<Pick<Cache, "match" | "put">>;
  wasm?: {
    initSync: (options: { module: ArrayBuffer }) => void;
    prepare: (bytes: Uint8Array, options: string) => Intake;
  };
}

const assetUrl = (name: AssetName) =>
  resolveInkvecAssetUrl(name, INKVEC_VENDOR_BASE_URL, globalThis.location?.origin);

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

async function prepareRasterBytes(
  blob: Blob,
  rawBytes: Uint8Array,
  binarize: boolean,
  normalizeOrientation: boolean,
): Promise<{ bytes: Uint8Array; normalizedOrientation: boolean }> {
  if (
    (!binarize && !normalizeOrientation) ||
    typeof createImageBitmap !== "function" ||
    typeof OffscreenCanvas === "undefined"
  ) {
    return { bytes: rawBytes, normalizedOrientation: false };
  }
  try {
    const bitmap = await createImageBitmap(blob);
    try {
      const w = bitmap.width;
      const h = bitmap.height;
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext("2d");
      if (!ctx) return { bytes: rawBytes, normalizedOrientation: false };
      ctx.drawImage(bitmap, 0, 0);
      if (binarize) {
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
      }
      const pngBlob = await canvas.convertToBlob({ type: "image/png" });
      return { bytes: new Uint8Array(await pngBlob.arrayBuffer()), normalizedOrientation: true };
    } finally {
      bitmap.close();
    }
  } catch {
    return { bytes: rawBytes, normalizedOrientation: false };
  }
}

export function createInkvecWorkerRunner(deps: Dependencies = {}) {
  const wasm = deps.wasm ?? inkvec;
  let initialized = false;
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
    report({ stage: "tracing" });
    const rawBytes = new Uint8Array(await request.blob.arrayBuffer());
    const orientation = readExifOrientation(rawBytes);
    const prepared = await prepareRasterBytes(
      request.blob,
      rawBytes,
      request.preset === "monochrome",
      orientation > 1,
    );
    const intake = wasm.prepare(prepared.bytes, JSON.stringify(buildInkvecOptions(request)));
    let consumed = false;
    try {
      // traceOnce moves ownership into Rust even if the trace itself throws.
      consumed = true;
      let svgText = intake.traceOnce();
      if (request.preset === "monochrome") svgText = enforceMonochromeSvg(svgText);
      if (orientation > 1 && !prepared.normalizedOrientation) {
        svgText = applyExifOrientationToSvg(svgText, orientation);
      }
      return {
        svgText,
        durationMs: performance.now() - start,
      };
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
