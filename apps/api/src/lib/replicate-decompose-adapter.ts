/**
 * Replicate client for layer decomposition via Qwen-Image-Layered.
 *
 * Qwen-Image-Layered is an end-to-end RGBA-VAE diffusion model. The same
 * weights are available on fal.ai, but fal currently cold-starts this model
 * for multiple minutes — unacceptable for a synchronous HTTP route.
 * Replicate keeps it warm, typical inference ~12s.
 *
 * Docs: https://replicate.com/qwen/qwen-image-layered
 */

import Replicate from "replicate";
import { env } from "../env";

const REPLICATE_MODEL = "qwen/qwen-image-layered";

export const DEFAULT_NUM_LAYERS = 4;

export interface QwenLayer {
  /** URL served by replicate.delivery; transient, should be re-hosted. */
  url: string;
  contentType: string;
}

export interface QwenLayeredResult {
  /** Layer 0 is the background; layers 1..N are foreground elements above it. */
  layers: QwenLayer[];
}

let client: Replicate | null = null;
let clientToken: string | null = null;

function getReplicateApiToken(): string | undefined {
  const token = process.env.REPLICATE_API_TOKEN || env.REPLICATE_API_TOKEN;
  const trimmed = token?.trim();
  return trimmed ? trimmed : undefined;
}

function getClient(): Replicate {
  const token = getReplicateApiToken();
  if (!token) {
    throw new Error(
      "Replicate not configured. Set REPLICATE_API_TOKEN to enable layer decomposition.",
    );
  }
  if (client && clientToken === token) return client;
  client = new Replicate({ auth: token });
  clientToken = token;
  return client;
}

export function isReplicateConfigured(): boolean {
  return !!getReplicateApiToken();
}

export async function runQwenLayered(
  imageUrl: string,
  numLayers: number = DEFAULT_NUM_LAYERS,
): Promise<QwenLayeredResult> {
  const replicate = getClient();

  // Output schema from the model is `string[]` (array of URLs).
  // Ordering per empirical verification: out-0 is the background,
  // out-1..N are foreground layers stacked above it.
  const output = (await replicate.run(REPLICATE_MODEL, {
    input: {
      image: imageUrl,
      num_layers: numLayers,
      description: "auto",
      go_fast: true,
      output_format: "webp",
      output_quality: 95,
    },
  })) as unknown;

  const urls = normalizeOutput(output);
  if (urls.length === 0) {
    throw new Error("Replicate Qwen-Image-Layered returned no layers");
  }

  return {
    layers: urls.map((url) => ({ url, contentType: "image/webp" })),
  };
}

/**
 * Replicate SDK may return:
 *   - string[] of URLs (what the schema promises)
 *   - FileOutput[] (SDK v1.x wraps URLs in helper objects with a .url() method)
 *   - a single string / FileOutput in pathological cases
 * Normalize to a flat string[] of URLs.
 */
function normalizeOutput(out: unknown): string[] {
  if (typeof out === "string") return [out];
  if (Array.isArray(out)) {
    return out.map(extractUrl).filter((u): u is string => !!u);
  }
  const single = extractUrl(out);
  return single ? [single] : [];
}

function extractUrl(v: unknown): string | null {
  if (typeof v === "string") return v;
  if (v && typeof v === "object") {
    // Replicate SDK FileOutput: has a .url() method returning URL | string
    const obj = v as { url?: unknown };
    if (typeof obj.url === "function") {
      try {
        const u = (obj.url as () => unknown)();
        if (typeof u === "string") return u;
        if (u instanceof URL) return u.toString();
      } catch {
        /* fall through */
      }
    }
    if (typeof obj.url === "string") return obj.url;
  }
  return null;
}
