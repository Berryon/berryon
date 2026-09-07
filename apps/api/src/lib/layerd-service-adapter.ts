import { z } from "zod";
import { env } from "../env";

const layerSchema = z.object({
  type: z.enum(["background", "subject"]),
  index: z.number().int().nonnegative(),
  bbox: z.object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    w: z.number().min(0).max(1),
    h: z.number().min(0).max(1),
  }),
  imageDataUrl: z.string().startsWith("data:image/png;base64,"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  quality: z.object({
    alphaCoverage: z.number().min(0).max(1),
    bboxArea: z.number().min(0).max(1),
  }),
});

const responseSchema = z.object({
  layers: z.array(layerSchema).min(1),
  totalDurationMs: z.number().nonnegative(),
  timings: z.record(z.string(), z.number().nonnegative()).optional(),
});

export type LayerDServiceResult = z.infer<typeof responseSchema>;

export function isLayerDServiceConfigured(): boolean {
  return Boolean(env.LAYERD_SERVICE_URL);
}

export async function runLayerDService(params: {
  imageUrl: string;
  maxIterations?: number;
}): Promise<LayerDServiceResult> {
  if (!env.LAYERD_SERVICE_URL) {
    throw new Error("LayerD service is not configured");
  }

  const headers = new Headers({ "content-type": "application/json" });
  if (env.LAYERD_SERVICE_TOKEN) {
    headers.set("authorization", `Bearer ${env.LAYERD_SERVICE_TOKEN}`);
  }

  const response = await fetch(new URL("/v1/decompose", env.LAYERD_SERVICE_URL), {
    method: "POST",
    headers,
    body: JSON.stringify({
      imageUrl: params.imageUrl,
      maxIterations: params.maxIterations ?? 3,
    }),
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`LayerD service failed (${response.status}): ${detail.slice(0, 500)}`);
  }

  return responseSchema.parse(await response.json());
}
