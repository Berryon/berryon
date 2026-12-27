import { MAX_UPLOAD_SIZE } from "@repo/shared";
import { editableLayerSchema } from "@repo/shared/editable-layer";
import sharp from "sharp";
import { z } from "zod";
import type { IAIService } from "../services/types";
import { renderLayerToPng } from "./internal-media/layer-render";
import {
  DEFAULT_DOWNLOAD_TIMEOUT_MS,
  DEFAULT_MEDIA_SOURCE_ALLOWLIST,
} from "./internal-media/policy";
import { fetchSourceBytes } from "./internal-media/processor";
import { getFalClient } from "./media-byok-context";
import { resolveUpstreamFalMediaUrl } from "./resolve-upstream-media-url";

const size = z.number().int().positive().max(16384);
const layerSchema = z.object({
  id: z.string().max(200),
  type: z.enum(["image", "text", "vector"]),
  subtype: z.string().optional(),
  z_order: z.number(),
  hidden: z.boolean().optional(),
  bbox: z.object({
    x: z.number().min(-16384).max(32768),
    y: z.number().min(-16384).max(32768),
    width: z.number().positive().max(16384),
    height: z.number().positive().max(16384),
  }),
  asset_path: z.string().optional(),
  text: z.string().optional(),
  text_style: z.record(z.string(), z.unknown()).optional(),
  style: z.record(z.string(), z.unknown()).optional(),
});
const documentSchema = z.object({
  canvas: z.object({ width: size, height: size }),
  layers: z.array(layerSchema).min(1).max(100),
});
type Layer = z.infer<typeof layerSchema>;

function editableContent(layer: Layer) {
  if (layer.type === "image") return undefined;
  if (layer.type === "vector") {
    const style = layer.style;
    return editableLayerSchema.parse({
      kind: "vector",
      color: style?.background_color,
      borderColor: style?.border_color,
      borderWidth: style?.border_width_px,
      borderRadius: style?.border_radius_px,
    });
  }
  const style = layer.text_style;
  return editableLayerSchema.parse({
    kind: "text",
    text: layer.text,
    color: style?.color,
    fontFamily: style?.font_family,
    fontSize: style?.font_size_px,
    fontWeight: style?.font_weight,
    lineHeight: style?.line_height,
    letterSpacing: style?.letter_spacing_px,
    textAlign: style?.text_align,
    alignX: style?.align_x,
    alignY: style?.align_y,
    noWrap: style?.no_wrap,
    uppercase: style?.uppercase,
    underline: style?.underline,
    italic: style?.italic,
  });
}

function fraction(value: number) {
  return Math.min(1, Math.max(0, value));
}

type Decompose = IAIService["decomposeImage"];

export const decomposeImageViaBria: Decompose = async (params) => {
  const start = Date.now();
  const textMode = params.textMode ?? "svg";
  const result = await getFalClient().subscribe("bria/ad-delayer", {
    input: { image_url: await resolveUpstreamFalMediaUrl(params.imageUrl), text_mode: textMode },
    onEnqueue: params.onProviderRequestId,
    timeout: 600_000,
  });
  return downloadBriaLayers(result, textMode, start);
};

export async function downloadBriaLayers(
  result: { data: unknown; requestId: string },
  textMode: string,
  start: number,
): ReturnType<Decompose> {
  const response = z
    .union([documentSchema, z.object({ result: documentSchema })])
    .parse(result.data);
  const { canvas, layers } = "result" in response ? response.result : response;
  const ids = new Set(layers.map((layer) => layer.id));
  const output: Awaited<ReturnType<Decompose>>["layers"] = [];
  const deadlineAt = Date.now() + DEFAULT_DOWNLOAD_TIMEOUT_MS;
  // Bound simultaneous decoded image memory. Each pair keeps both halves for later switching.
  for (const layer of layers.sort((a, b) => a.z_order - b.z_order)) {
    const { x, y, width, height } = layer.bbox;
    const editable = editableContent(layer);
    let imageData: Buffer;
    if (editable) {
      imageData = (
        await renderLayerToPng({
          content: editable,
          width: Math.max(1, Math.round(width)),
          height: Math.max(1, Math.round(height)),
        })
      ).data;
    } else {
      if (!layer.asset_path) throw new Error("Bria image layer is missing its asset");
      const { bytes } = await fetchSourceBytes(layer.asset_path, "image", {
        allowlist: DEFAULT_MEDIA_SOURCE_ALLOWLIST,
        deadlineAt,
        downloadTimeoutMs: DEFAULT_DOWNLOAD_TIMEOUT_MS,
        maxDownloadBytes: MAX_UPLOAD_SIZE,
        fetchImpl: fetch,
      });
      imageData = await sharp(bytes, { limitInputPixels: 16_777_216 }).png().toBuffer();
    }
    const pairId = layer.id.replace(/_(svg|font)$/, "");
    const paired = pairId !== layer.id && ids.has(`${pairId}_svg`) && ids.has(`${pairId}_font`);
    output.push({
      index: output.length,
      type: output.length === 0 && layer.subtype === "background" ? "background" : "subject",
      name: layer.id,
      imageData,
      mimeType: "image/png",
      bbox: {
        x: fraction(x / canvas.width),
        y: fraction(y / canvas.height),
        w: fraction(width / canvas.width),
        h: fraction(height / canvas.height),
      },
      metadata: {
        editable,
        canvasSize: canvas,
        layoutBounds: layer.bbox,
        zOrder: layer.z_order,
        ...(paired
          ? { pairId, hidden: layer.id !== `${pairId}_${textMode}` }
          : { hidden: layer.hidden }),
      },
    });
  }
  return {
    strategy: "bria-ad-delayer",
    layers: output,
    providerRequestId: result.requestId,
    totalDurationMs: Date.now() - start,
  };
}
