import { z } from "zod";

const color = z.string().regex(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i);
const bounded = z.number().finite();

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
  borderRadius: bounded.min(0).max(4096).default(0),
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

export const editableLayerSchema = z.discriminatedUnion("kind", [
  editableTextLayerSchema,
  editableVectorLayerSchema,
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
