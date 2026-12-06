import { z } from "zod";

export const artworkCopySchema = z.string().min(1).max(256);
export const textBlockSchema = z.strictObject({
  text: artworkCopySchema,
  anchor: z.enum(["top-left", "top-right", "bottom-left", "bottom-right", "center"]),
  maxWidthFraction: z.number().min(0.05).max(1).default(0.8),
  fontRole: z.enum(["title", "body", "price"]),
  weight: z.enum(["regular", "bold"]).default("regular"),
  color: z
    .string()
    .regex(/^#[a-fA-F0-9]{6}$/)
    .default("#171717"),
  alignment: z.enum(["left", "center", "right"]).optional(),
  lineHeight: z.number().min(1).max(2).default(1.2),
});
export const exactTextSchema = z.array(textBlockSchema).min(1).max(8);
export type TextBlock = z.infer<typeof textBlockSchema>;
