import { z } from "zod";

const color = z.string().regex(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i);
const bounded = z.number().finite();
const radius = bounded.min(0).max(4096);

// CSS order: top left, top right, bottom right, bottom left.
export const cornerRadiiSchema = z.tuple([radius, radius, radius, radius]);
export type CornerRadii = z.infer<typeof cornerRadiiSchema>;

export const editableTextLayerSchema = z.object({
  kind: z.literal("text"),
  text: z.string().max(10000),
  fontFamily: z.string().max(200),
  fontSize: bounded.min(1).max(4096),
  fontWeight: z.number().int().min(100).max(900),
  color,
  lineHeight: bounded.min(0.1).max(10),
  letterSpacing: bounded.min(-100).max(500).default(0),
  textAlign: z.enum(["left", "center", "right"]).default("left"),
  alignX: z.enum(["flex-start", "center", "flex-end"]).default("flex-start"),
  alignY: z.enum(["flex-start", "center", "flex-end"]).default("flex-start"),
  noWrap: z.boolean().default(false),
  uppercase: z.boolean().default(false),
  underline: z.boolean().default(false),
  italic: z.boolean().default(false),
});

export const editableVectorLayerSchema = z.object({
  kind: z.literal("vector"),
  color: color.default("#00000000"),
  gradient: z
    .object({
      kind: z.enum(["linear", "radial"]),
      angle: bounded.min(-360).max(360).default(0),
      stops: z
        .array(z.object({ offset: bounded.min(0).max(1), color }))
        .min(2)
        .max(32),
    })
    .optional(),
  borderRadius: radius.default(0),
  borderRadiusCorners: cornerRadiiSchema.optional(),
  borderWidth: bounded.min(0).max(512).default(0),
  borderColor: color.default("#00000000"),
  shadow: z
    .object({
      x: bounded.min(-4096).max(4096),
      y: bounded.min(-4096).max(4096),
      blur: bounded.min(0).max(512),
      spread: bounded.min(-512).max(512),
      color,
      inset: z.boolean().default(false),
    })
    .optional(),
});

export const editableSvgLayerSchema = z.object({
  kind: z.literal("svg"),
  svgText: z.string().min(1).max(500_000),
});

export const editableLayerSchema = z.discriminatedUnion("kind", [
  editableTextLayerSchema,
  editableVectorLayerSchema,
  editableSvgLayerSchema,
]);
export type EditableLayer = z.infer<typeof editableLayerSchema>;

// Rendered previews use the existing media lifecycle; editable data stays with the result.
export const layerRenderSchema = z
  .object({
    width: z.number().int().min(1).max(8192),
    height: z.number().int().min(1).max(8192),
    content: editableLayerSchema,
  })
  .refine(({ width, height }) => width * height <= 16_777_216, "Layer render exceeds pixel limit");
export type LayerRender = z.infer<typeof layerRenderSchema>;

function fitCornerRadii(width: number, height: number, radii: CornerRadii): CornerRadii {
  const [tl, tr, br, bl] = radii;
  // CSS scales every corner by the same factor when two adjacent radii overlap.
  const factor = Math.min(
    1,
    width / (Math.max(tl + tr, bl + br) || 1),
    height / (Math.max(tl + bl, tr + br) || 1),
  );
  return [tl * factor, tr * factor, br * factor, bl * factor];
}

export function roundedRectPath(
  width: number,
  height: number,
  radii: CornerRadii,
  inset = 0,
): string {
  const edge = Math.max(0, Math.min(inset, width / 2, height / 2));
  const right = width - edge;
  const bottom = height - edge;
  let [tl, tr, br, bl] = fitCornerRadii(width, height, radii);
  if (edge > 0) {
    [tl, tr, br, bl] = fitCornerRadii(right - edge, bottom - edge, [
      Math.max(0, tl - edge),
      Math.max(0, tr - edge),
      Math.max(0, br - edge),
      Math.max(0, bl - edge),
    ]);
  }
  return [
    `M ${edge + tl} ${edge}`,
    `H ${right - tr} A ${tr} ${tr} 0 0 1 ${right} ${edge + tr}`,
    `V ${bottom - br} A ${br} ${br} 0 0 1 ${right - br} ${bottom}`,
    `H ${edge + bl} A ${bl} ${bl} 0 0 1 ${edge} ${bottom - bl}`,
    `V ${edge + tl} A ${tl} ${tl} 0 0 1 ${edge + tl} ${edge} Z`,
  ].join(" ");
}
