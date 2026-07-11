import sharp from "sharp";
import type { IAIService } from "../services/types";

export const DECOMPOSE_LAB_STRATEGIES = ["qwen-layered"] as const;
export const DECOMPOSE_LAB_NUM_LAYERS = [2, 3, 4, 5, 6, 7, 8] as const;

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
  imageDataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  areaPercent: number;
}

interface LabArtifact {
  id: string;
  label: string;
  imageDataUrl: string;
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
}

const STRATEGY_LABELS: Record<DecomposeLabStrategy, string> = {
  "qwen-layered": "Qwen layered baseline",
};

function dataUrl(buffer: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${buffer.toString("base64")}`;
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
): Promise<Omit<LabRunResult, "durationMs">> {
  const result = await aiService.decomposeImage({ imageUrl, numLayers });
  const layers = await Promise.all(
    result.layers.map(async (layer) => {
      const size = await imageSize(layer.imageData);
      return {
        id: `qwen-layered-${layer.index}`,
        type: layer.type,
        index: layer.index,
        bbox: layer.bbox,
        imageDataUrl: dataUrl(layer.imageData, layer.mimeType),
        mimeType: layer.mimeType,
        width: size.width,
        height: size.height,
        areaPercent: layer.type === "background" ? 100 : layer.bbox.w * layer.bbox.h * 100,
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
    summary: `Qwen-Image-Layered requested ${numLayers} layers; the provider decides which semantic components occupy those layers.`,
  };
}

async function runStrategySafely(
  strategy: DecomposeLabStrategy,
  imageUrl: string,
  aiService: IAIService,
  numLayers: DecomposeLabNumLayers,
): Promise<LabRunResult> {
  const start = Date.now();
  try {
    const result = await runQwenLayered(aiService, imageUrl, numLayers);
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
  aiService: IAIService;
}) {
  const start = Date.now();
  const results = await Promise.all(
    params.strategies.map((strategy) =>
      runStrategySafely(strategy, params.imageUrl, params.aiService, params.numLayers),
    ),
  );

  return {
    imageUrl: params.imageUrl,
    numLayers: params.numLayers,
    startedAt: new Date(start).toISOString(),
    totalDurationMs: Date.now() - start,
    results,
  };
}
