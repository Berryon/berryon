import {
  cornerRadiiSchema,
  type EditableLayer,
  editableLayerSchema,
  layerMetadataSchema,
  layerRenderSchema,
} from "@repo/shared";
import { z } from "zod";
import type { ProviderOutput } from "../../workflow/contracts";

const finite = z.number().finite();
const bounds = z.object({
  x: finite.min(-16384).max(32768),
  y: finite.min(-16384).max(32768),
  width: finite.positive().max(8192),
  height: finite.positive().max(8192),
});
const textStyle = z.object({
  color: z.string(),
  font_family: z.string(),
  font_weight: finite,
  font_size_px: finite,
  line_height: finite.default(1.2),
  letter_spacing_px: finite.optional(),
  text_align: z.enum(["left", "center", "right"]).optional(),
  align_x: z.enum(["flex-start", "center", "flex-end"]).optional(),
  align_y: z.enum(["flex-start", "center", "flex-end"]).optional(),
  uppercase: z.boolean().optional(),
  underline: z.boolean().optional(),
  italic: z.boolean().optional(),
  no_wrap: z.boolean().optional(),
});
const vectorStyle = z.object({
  background_color: z.string().optional(),
  border_width_px: finite.min(0).max(512).optional(),
  border_color: z.string().optional(),
  border_radius_px: finite.nonnegative().optional(),
  border_radius_percent: finite.min(0).max(100).optional(),
  border_radius_corners_px: cornerRadiiSchema.nullish().catch(undefined),
  background_gradient: z
    .object({
      kind: z.enum(["linear", "radial"]),
      angle_deg: finite.optional(),
      stops: z
        .array(z.object({ offset: finite, color: z.string() }))
        .min(2)
        .max(32),
    })
    .nullable()
    .optional(),
  box_shadow: z
    .object({
      offset_x_px: finite,
      offset_y_px: finite,
      blur_px: finite,
      spread_px: finite,
      color: z.string(),
      inset: z.boolean().optional(),
    })
    .nullable()
    .optional(),
});
const base = z.object({
  id: z.string().min(1).max(200),
  subtype: z.string().max(200),
  z_order: finite,
  bbox: bounds,
  hidden: z.boolean().optional(),
});
const layerSchema = z.discriminatedUnion("type", [
  base.extend({
    type: z.literal("image"),
    asset_path: z.string().url().max(4096).optional(),
    style: vectorStyle.optional(),
    image_fit: z
      .object({
        object_fit: z.enum(["cover", "contain"]),
        object_position_x: z.enum(["left", "center", "right"]).optional(),
        object_position_y: z.enum(["top", "center", "bottom"]).optional(),
      })
      .optional(),
  }),
  base.extend({ type: z.literal("text"), text: z.string().max(10000), text_style: textStyle }),
  base.extend({
    type: z.literal("vector"),
    style: vectorStyle.optional(),
    asset_path: z.string().max(4096).nullish(),
  }),
]);
const resultSchema = z.object({
  canvas: z.object({
    width: z.number().int().positive().max(800),
    height: z.number().int().positive().max(800),
  }),
  layers: z.array(layerSchema).min(1).max(128),
});
type Layer = z.infer<typeof layerSchema>;

function sourceUrl(value: string): string {
  const url = new URL(value);
  // This endpoint currently serves assets from Bria; never dereference arbitrary result URLs.
  if (
    url.protocol !== "https:" ||
    url.hostname !== "temp.bria.ai" ||
    url.username ||
    url.password ||
    url.port ||
    url.hash
  )
    throw new Error("Untrusted Bria layer URL");
  return url.href;
}

function editable(layer: Layer): EditableLayer | undefined {
  if (layer.type === "image") return undefined;
  if (layer.type === "text") {
    const style = layer.text_style;
    return editableLayerSchema.parse({
      kind: "text",
      text: layer.text,
      fontFamily: style.font_family,
      fontSize: style.font_size_px,
      fontWeight: style.font_weight,
      color: style.color,
      lineHeight: style.line_height,
      letterSpacing: style.letter_spacing_px,
      textAlign: style.text_align,
      alignX: style.align_x,
      alignY: style.align_y,
      noWrap: style.no_wrap,
      uppercase: style.uppercase,
      underline: style.underline,
      italic: style.italic,
    });
  }
  const style = layer.style;
  if (!style) return undefined;
  const shadow = style.box_shadow;
  const gradient = style.background_gradient;
  return editableLayerSchema.parse({
    kind: "vector",
    color: style.background_color,
    borderWidth: style.border_width_px,
    borderColor: style.border_color,
    borderRadius:
      style.border_radius_px ??
      (Math.min(layer.bbox.width, layer.bbox.height) * (style.border_radius_percent ?? 0)) / 100,
    ...(style.border_radius_corners_px && { borderRadiusCorners: style.border_radius_corners_px }),
    ...(gradient
      ? { gradient: { kind: gradient.kind, angle: gradient.angle_deg, stops: gradient.stops } }
      : {}),
    ...(shadow
      ? {
          shadow: {
            x: shadow.offset_x_px,
            y: shadow.offset_y_px,
            blur: shadow.blur_px,
            spread: shadow.spread_px,
            color: shadow.color,
            inset: shadow.inset,
          },
        }
      : {}),
  });
}

function isVisibleCanvasBackground({
  layerMetadata,
  sourceUrl,
  layerRender,
}: ProviderOutput): boolean {
  if (layerMetadata?.layerType !== "background" || layerMetadata.hidden) return false;
  const bounds = layerMetadata.bbox;
  if (bounds?.w !== 1 || bounds.h !== 1) return false;
  if (sourceUrl) return true;
  const content = layerRender?.content;
  if (content?.kind !== "vector") return false;
  const visible = (color: string) => color.length === 7 || !color.endsWith("00");
  return content.gradient
    ? content.gradient.stops.some((stop) => visible(stop.color))
    : visible(content.color);
}

export function parseBriaLayerResult(value: unknown, textMode: "svg" | "font"): ProviderOutput[] {
  // Raw fal queue results are the document itself; SDK callers wrap it in { data, requestId }.
  const { canvas, layers } = resultSchema.parse(value);
  const byId = new Map(layers.map((layer) => [layer.id, layer]));
  if (byId.size !== layers.length) throw new Error("Duplicate Bria layer identity");
  // Placeholders and style-only images are never outline/font pair members.
  for (const [id, layer] of byId) {
    if ((layer.type === "image" && !layer.asset_path) || (layer.type === "vector" && !layer.style))
      byId.delete(id);
  }
  const selected: { layer: Layer; text?: Layer; pairId?: string; hidden: boolean }[] = [];
  let hasBackgroundPlaceholder = false;
  for (const layer of layers) {
    if (layer.type !== "text" && !(layer.type === "image" && layer.asset_path)) {
      if (!layer.style) {
        if (layer.asset_path) throw new Error("Bria asset-bearing vector is missing its style");
        if (layer.subtype !== "background")
          throw new Error("Bria layer is missing its asset and style");
        hasBackgroundPlaceholder = true;
        continue;
      }
      if (layer.type === "image") {
        selected.push({
          layer: { ...layer, type: "vector", style: layer.style },
          hidden: layer.hidden ?? false,
        });
        continue;
      }
    }
    const pairedId = layer.id.replace(/_(?:svg|font)$/, "");
    const outline = byId.get(`${pairedId}_svg`);
    const font = byId.get(`${pairedId}_font`);
    if (pairedId !== layer.id && outline?.type === "image" && font) {
      if (font.type === "vector") throw new Error("Invalid Bria font representation");
      if (layer !== outline) continue;
      // A logo's font fallback is still an image; preserve it without inventing editable text.
      const representation = textMode === "font" && font.type === "image" ? font : outline;
      selected.push({
        layer: representation,
        ...(font.type === "text" ? { text: font } : {}),
        pairId: pairedId,
        hidden: outline.hidden === true && font.hidden === true,
      });
    } else selected.push({ layer, hidden: layer.hidden ?? false });
  }
  selected.sort((a, b) => a.layer.z_order - b.layer.z_order);
  if (selected.length > 64) throw new Error("Bria returned more than 64 semantic layers");
  const outputs = selected.map(({ layer, text, pairId, hidden }, index): ProviderOutput => {
    const content = editable(text ?? layer);
    const bbox = text?.bbox ?? layer.bbox;
    const clippedX = Math.max(0, Math.min(canvas.width, bbox.x));
    const clippedY = Math.max(0, Math.min(canvas.height, bbox.y));
    const metadata = layerMetadataSchema.parse({
      layerIndex: index,
      layerType: layer.subtype === "background" ? "background" : "subject",
      decompositionStrategy: "bria-ad-delayer",
      name: layer.subtype.replaceAll("_", " "),
      description: content?.kind === "text" ? content.text : layer.subtype,
      canvasSize: canvas,
      editable: content,
      ...(layer.type === "image" && layer.style
        ? { imageStyle: editable({ ...layer, type: "vector", style: layer.style }) }
        : {}),
      textMode,
      hidden,
      ...(pairId ? { pairId } : {}),
      ...(layer.type === "image" && layer.image_fit
        ? {
            imageFit: {
              fit: layer.image_fit.object_fit,
              positionX: layer.image_fit.object_position_x ?? "center",
              positionY: layer.image_fit.object_position_y ?? "center",
            },
          }
        : {}),
      zOrder: layer.z_order,
      bbox: {
        x: clippedX / canvas.width,
        y: clippedY / canvas.height,
        w: Math.max(0, Math.min(canvas.width, bbox.x + bbox.width) - clippedX) / canvas.width,
        h: Math.max(0, Math.min(canvas.height, bbox.y + bbox.height) - clippedY) / canvas.height,
      },
      layoutBounds: bbox,
    });
    if (layer.type === "image" && layer.asset_path)
      return {
        index,
        mediaType: "image",
        sourceUrl: sourceUrl(layer.asset_path),
        layerMetadata: metadata,
      };
    if (!content) throw new Error("Bria editable layer content is missing");
    return {
      index,
      mediaType: "image",
      layerRender: layerRenderSchema.parse({
        width: Math.ceil(bbox.width),
        height: Math.ceil(bbox.height),
        content,
      }),
      layerMetadata: metadata,
    };
  });
  if (hasBackgroundPlaceholder && !outputs.some(isVisibleCanvasBackground))
    throw new Error("Bria background placeholder has no full-canvas background");
  return outputs;
}
