import { randomUUID } from "node:crypto";
import type { DecomposeProcessingMode } from "@repo/shared";
import sharp from "sharp";
import type { IAIService } from "../services/types";
import { isLayerDServiceConfigured, runLayerDService } from "./layerd-service-adapter";
import { uploadToR2 } from "./r2";

export const DECOMPOSE_LAB_STRATEGIES = ["seedream-layerize", "qwen-layered", "layerd"] as const;
export const DECOMPOSE_LAB_NUM_LAYERS = [2, 3, 4, 5, 6, 7, 8] as const;
export const DECOMPOSE_LAB_PROCESSING_MODES = ["fast", "quality"] as const;

export type DecomposeLabStrategy = (typeof DECOMPOSE_LAB_STRATEGIES)[number];
export type DecomposeLabNumLayers = (typeof DECOMPOSE_LAB_NUM_LAYERS)[number];

type LabLayerType = "background" | "subject";
type LabRunStatus = "succeeded" | "failed";

interface LayerBoundingBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface LabLayer {
  id: string;
  type: LabLayerType;
  index: number;
  bbox: LayerBoundingBox;
  imageUrl: string;
  mimeType: string;
  width: number;
  height: number;
  areaPercent: number;
  quality?: {
    alphaCoverage: number;
    bboxArea: number;
  };
}

interface LabArtifact {
  id: string;
  label: string;
  imageUrl: string;
  mimeType: string;
  width: number;
  height: number;
}

interface LabRunResult {
  strategy: DecomposeLabStrategy;
  label: string;
  status: LabRunStatus;
  durationMs: number;
  layers: LabLayer[];
  artifacts: LabArtifact[];
  summary: string;
  providerRequestId?: string;
  error?: string;
  warnings?: string[];
  timings?: Record<string, number>;
}

const STRATEGY_LABELS: Record<DecomposeLabStrategy, string> = {
  "seedream-layerize": "Seedream 5 Pro Layerize",
  "qwen-layered": "Qwen layered baseline",
  layerd: "LayerD pixel-preserving baseline",
};

async function persistLabImage(buffer: Buffer, mimeType: string): Promise<string> {
  const result = await uploadToR2({
    key: `generation-staging/labs/${randomUUID()}.png`,
    data: buffer,
    contentType: mimeType,
  });
  return result.url;
}

function formatLabError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);

  const cause = (error as Error & { cause?: unknown }).cause;
  if (cause instanceof Error && cause.message && cause.message !== error.message) {
    return `${error.message}: ${cause.message}`;
  }
  if (typeof cause === "object" && cause !== null) {
    const record = cause as Record<string, unknown>;
    const code = typeof record.code === "string" ? record.code : null;
    const message = typeof record.message === "string" ? record.message : null;
    if (code && message) return `${error.message}: ${code} ${message}`;
    if (code) return `${error.message}: ${code}`;
    if (message) return `${error.message}: ${message}`;
  }

  return error.message;
}

async function imageSize(buffer: Buffer): Promise<{ width: number; height: number }> {
  const metadata = await sharp(buffer).metadata();
  return { width: metadata.width ?? 0, height: metadata.height ?? 0 };
}

async function runQwenLayered(
  aiService: IAIService,
  imageUrl: string,
  numLayers: DecomposeLabNumLayers,
  processingMode: DecomposeProcessingMode,
): Promise<Omit<LabRunResult, "durationMs">> {
  const result = await aiService.decomposeImage({
    imageUrl,
    numLayers,
    mode: processingMode,
    strategy: "qwen-layered",
  });
  const layers = await Promise.all(
    result.layers.map(async (layer) => {
      const size = await imageSize(layer.imageData);
      return {
        id: `qwen-layered-${layer.index}`,
        type: layer.type,
        index: layer.index,
        bbox: layer.bbox,
        imageUrl: await persistLabImage(layer.imageData, layer.mimeType),
        mimeType: layer.mimeType,
        width: size.width,
        height: size.height,
        areaPercent: layer.type === "background" ? 100 : layer.bbox.w * layer.bbox.h * 100,
        ...(layer.quality ? { quality: layer.quality } : {}),
      };
    }),
  );

  return {
    strategy: "qwen-layered",
    label: STRATEGY_LABELS["qwen-layered"],
    status: "succeeded",
    layers,
    artifacts: [],
    providerRequestId: result.providerRequestId,
    timings: result.timings,
    summary: `Qwen-Image-Layered requested ${numLayers} layers in ${processingMode} mode; the provider decides which semantic components occupy those layers.`,
  };
}

async function runSeedreamLayerize(
  aiService: IAIService,
  imageUrl: string,
  processingMode: DecomposeProcessingMode,
): Promise<Omit<LabRunResult, "durationMs">> {
  const result = await aiService.decomposeImage({
    imageUrl,
    mode: processingMode,
    strategy: "seedream-layerize",
  });
  const layers = await Promise.all(
    result.layers.map(async (layer) => {
      const size = await imageSize(layer.imageData);
      return {
        id: `seedream-layerize-${layer.index}`,
        type: layer.type,
        index: layer.index,
        bbox: layer.bbox,
        imageUrl: await persistLabImage(layer.imageData, layer.mimeType),
        mimeType: layer.mimeType,
        width: size.width,
        height: size.height,
        areaPercent: layer.type === "background" ? 100 : layer.bbox.w * layer.bbox.h * 100,
        ...(layer.quality ? { quality: layer.quality } : {}),
      };
    }),
  );

  return {
    strategy: "seedream-layerize",
    label: STRATEGY_LABELS["seedream-layerize"],
    status: "succeeded",
    layers,
    artifacts: [],
    providerRequestId: result.providerRequestId,
    timings: result.timings,
    summary: `Seedream automatically selected ${layers.length} layers in ${processingMode} mode.`,
  };
}

async function runLayerDForImage(imageUrl: string): Promise<Omit<LabRunResult, "durationMs">> {
  const result = await runLayerDService({ imageUrl });
  return {
    strategy: "layerd",
    label: STRATEGY_LABELS.layerd,
    status: "succeeded",
    layers: await Promise.all(
      result.layers.map(async (layer) => ({
        id: `layerd-${layer.index}`,
        type: layer.type,
        index: layer.index,
        bbox: layer.bbox,
        imageUrl: await persistLabImage(
          Buffer.from(layer.imageDataUrl.slice(layer.imageDataUrl.indexOf(",") + 1), "base64"),
          "image/png",
        ),
        mimeType: "image/png",
        width: layer.width,
        height: layer.height,
        areaPercent: layer.type === "background" ? 100 : layer.bbox.w * layer.bbox.h * 100,
        quality: layer.quality,
      })),
    ),
    artifacts: [],
    timings: result.timings,
    summary:
      "LayerD iteratively extracts top layers with BiRefNet and completes backgrounds with LaMa.",
  };
}

async function runStrategySafely(
  strategy: DecomposeLabStrategy,
  imageUrl: string,
  aiService: IAIService,
  numLayers: DecomposeLabNumLayers,
  processingMode: DecomposeProcessingMode,
): Promise<LabRunResult> {
  const start = Date.now();
  try {
    let result: Omit<LabRunResult, "durationMs">;
    if (strategy === "layerd") {
      result = await runLayerDForImage(imageUrl);
    } else if (strategy === "seedream-layerize") {
      result = await runSeedreamLayerize(aiService, imageUrl, processingMode);
    } else {
      result = await runQwenLayered(aiService, imageUrl, numLayers, processingMode);
    }
    return { ...result, durationMs: Date.now() - start };
  } catch (error) {
    return {
      strategy,
      label: STRATEGY_LABELS[strategy],
      status: "failed",
      durationMs: Date.now() - start,
      layers: [],
      artifacts: [],
      summary: "This strategy did not produce lab artifacts.",
      error: formatLabError(error),
    };
  }
}

export async function runDecomposeLabExperiment(params: {
  imageUrl: string;
  strategies: DecomposeLabStrategy[];
  numLayers: DecomposeLabNumLayers;
  processingMode?: DecomposeProcessingMode;
  aiService: IAIService;
}) {
  const start = Date.now();
  const processingMode = params.processingMode ?? "fast";
  const results = await Promise.all(
    params.strategies.map((strategy) =>
      runStrategySafely(
        strategy,
        params.imageUrl,
        params.aiService,
        params.numLayers,
        processingMode,
      ),
    ),
  );

  return {
    imageUrl: params.imageUrl,
    numLayers: params.numLayers,
    processingMode,
    capabilities: {
      layerdConfigured: isLayerDServiceConfigured(),
    },
    startedAt: new Date(start).toISOString(),
    totalDurationMs: Date.now() - start,
    results,
  };
}
