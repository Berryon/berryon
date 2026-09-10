import { BRAND_FONT_IDS, getBrandFont } from "@repo/shared";
import type { TLTextShape } from "tldraw";
import { z } from "zod";

export const textLayoutSchema = z.object({
  fontId: z.enum(BRAND_FONT_IDS).default("noto-sans-sc"),
  fontSize: z.number().min(1).max(2048).default(32),
  fontWeight: z.number().min(100).max(900).default(400),
  lineHeight: z.number().min(0.5).max(5).default(1.2),
  letterSpacing: z.number().min(-100).max(500).default(0),
  color: z
    .string()
    .regex(/^#[\da-f]{6}$/i)
    .default("#ffffff"),
  strokeWidth: z.number().min(0).max(30).default(0),
  strokeColor: z
    .string()
    .regex(/^#[\da-f]{6}$/i)
    .default("#000000"),
  shadowBlur: z.number().min(0).max(100).default(0),
});
export type TextLayout = z.infer<typeof textLayoutSchema>;
export const defaultTextLayout = textLayoutSchema.parse({});
export function getTextLayout(shape: Pick<TLTextShape, "meta">) {
  const result = textLayoutSchema.safeParse(shape.meta.textLayout);
  return result.success ? result.data : null;
}
export function supportedWeight(fontId: TextLayout["fontId"], weight: number) {
  const range = getBrandFont(fontId)!.weight.split(" ").map(Number);
  return Math.max(range[0], Math.min(range.at(-1)!, weight));
}
