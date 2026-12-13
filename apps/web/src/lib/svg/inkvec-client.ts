import type { InkvecMessage, InkvecProgress, InkvecTrace } from "./inkvec.worker";
import type { InkvecRequest } from "./inkvec-options";
import { inspectVectorizedSvg } from "./inkvec-presets";
import { sanitizeSvgDocument } from "./svg-sanitize";

const createInlineWorker = async (): Promise<Worker> => {
  // Always spawn via Vite's inline blob worker so CDN asset bases stay same-origin.
  const { default: InkvecWorker } = await import("./inkvec.worker?worker&inline");
  return new InkvecWorker();
};

export type InkvecResult = InkvecTrace & ReturnType<typeof inspectVectorizedSvg>;
export class InkvecClient {
  private worker?: Worker;
  private workerPromise?: Promise<Worker>;
  private generation = 0;
  private rejectActive?: (error: Error) => void;

  constructor(private readonly createWorker: () => Worker | Promise<Worker> = createInlineWorker) {}

  trace(
    request: InkvecRequest,
    onProgress?: (progress: InkvecProgress) => void,
  ): Promise<InkvecResult> {
    if (this.rejectActive) this.dispose();
    const runGeneration = this.generation;
    return new Promise((resolve, reject) => {
      this.rejectActive = reject;
      const clear = (worker?: Worker) => {
        if (this.rejectActive === reject) this.rejectActive = undefined;
        if (!worker) return;
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
      };
      const fail = (worker?: Worker) => {
        if (this.rejectActive !== reject || this.generation !== runGeneration) return;
        clear(worker);
        this.dispose();
        reject(new Error("INKVEC_TRACE_FAILED"));
      };
      const startOnWorker = (worker: Worker) => {
        if (this.generation !== runGeneration || this.rejectActive !== reject) {
          if (worker !== this.worker) worker.terminate();
          return;
        }
        this.worker = worker;
        this.workerPromise = undefined;
        worker.onerror = worker.onmessageerror = () => fail(worker);
        worker.onmessage = ({ data }: MessageEvent<InkvecMessage>) => {
          if (this.generation !== runGeneration || this.rejectActive !== reject) return;
          if (data.type === "progress") return onProgress?.(data.progress);
          if (data.type === "error") return fail(worker);
          try {
            const clean = sanitizeSvgDocument(data.result.svgText);
            if (!clean) return fail(worker);
            const metrics = inspectVectorizedSvg(clean.svgText);
            clear(worker);
            resolve({ ...data.result, svgText: clean.svgText, ...metrics });
          } catch {
            fail(worker);
          }
        };
        try {
          worker.postMessage(request);
        } catch {
          fail(worker);
        }
      };

      if (this.worker) {
        startOnWorker(this.worker);
        return;
      }

      try {
        if (!this.workerPromise) {
          const created = this.createWorker();
          if (!(created instanceof Promise)) {
            startOnWorker(created);
            return;
          }
          this.workerPromise = created;
        }
      } catch {
        fail();
        return;
      }

      void this.workerPromise.then(startOnWorker, () => fail());
    });
  }

  dispose() {
    this.generation++;
    this.workerPromise = undefined;
    this.worker?.terminate();
    this.worker = undefined;
    const reject = this.rejectActive;
    this.rejectActive = undefined;
    reject?.(new DOMException("", "AbortError"));
  }
}
