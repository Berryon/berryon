import { fal } from "@fal-ai/client";
import type { DecomposeProcessingMode } from "@repo/shared";
import { ensureFalInitialized } from "./fal-ai";

export const SEEDREAM_LAYERIZE_ENDPOINT = "bytedance/seedream/v5/pro/layerize";
const SEEDREAM_LAYERIZE_TIMEOUT_MS = 300_000;

interface FalImage {
  url: string;
  content_type?: string;
  width?: number | null;
  height?: number | null;
}

interface FalLayerBoundingBox {
  absolute: number[];
  normalized: number[];
}

interface FalSeedreamLayer {
  image: FalImage;
  z_index: number;
  bounding_box?: FalLayerBoundingBox | null;
  name?: string | null;
  description?: string | null;
}

interface FalSeedreamLayerizeOutput {
  layers?: FalSeedreamLayer[];
}

export interface SeedreamLayerizeResult {
  layers: Array<{
    url: string;
    contentType: string;
    zIndex: number;
    boundingBox?: {
      absolute: [number, number, number, number];
      normalized: [number, number, number, number];
    };
    name?: string;
    description?: string;
  }>;
  providerRequestId?: string;
}

function fourNumbers(value: number[] | undefined): [number, number, number, number] | null {
  if (!value || value.length !== 4 || value.some((entry) => !Number.isFinite(entry))) {
    return null;
  }
  return [value[0], value[1], value[2], value[3]];
}

export function normalizeSeedreamLayerizeOutput(
  output: FalSeedreamLayerizeOutput,
): SeedreamLayerizeResult["layers"] {
  if (!Array.isArray(output.layers)) return [];

  return output.layers
    .filter(
      (layer): layer is FalSeedreamLayer =>
        Boolean(layer?.image?.url) && Number.isInteger(layer.z_index),
    )
    .sort((left, right) => left.z_index - right.z_index)
    .map((layer) => {
      const absolute = fourNumbers(layer.bounding_box?.absolute);
      const normalized = fourNumbers(layer.bounding_box?.normalized);
      const boundingBox =
        absolute && normalized
          ? {
              absolute,
              normalized,
            }
          : undefined;

      return {
        url: layer.image.url,
        contentType: layer.image.content_type || "image/png",
        zIndex: layer.z_index,
        ...(boundingBox ? { boundingBox } : {}),
        ...(layer.name ? { name: layer.name } : {}),
        ...(layer.description ? { description: layer.description } : {}),
      };
    });
}

export async function runSeedreamLayerize(params: {
  imageUrl: string;
  mode?: DecomposeProcessingMode;
  onProviderRequestId?: (requestId: string) => void;
}): Promise<SeedreamLayerizeResult> {
  ensureFalInitialized();

  const result = await fal.subscribe(SEEDREAM_LAYERIZE_ENDPOINT, {
    input: {
      image_url: params.imageUrl,
      prompt: "",
      image_size: params.mode === "quality" ? "auto_2K" : "auto_1K",
      enhance_prompt_mode: params.mode === "quality" ? "standard" : "fast",
      enable_safety_checker: true,
    },
    timeout: SEEDREAM_LAYERIZE_TIMEOUT_MS,
    onEnqueue: params.onProviderRequestId,
  });
  params.onProviderRequestId?.(result.requestId);

  const layers = normalizeSeedreamLayerizeOutput(result.data as FalSeedreamLayerizeOutput);
  if (layers.length === 0) {
    throw new Error("Seedream 5 Pro Layerize returned no layers");
  }

  return {
    layers,
    providerRequestId: result.requestId,
  };
}
