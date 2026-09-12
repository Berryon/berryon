import { z } from "zod";

export const thumbnailStyleSchema = z.enum(["editorial", "bold", "cinematic", "collage"]);
export const thumbnailRatioSchema = z.enum(["16:9", "3:4", "9:16"]);
export const thumbnailOptionsSchema = z.object({
  style: thumbnailStyleSchema,
  headline: z.string().trim().max(80),
  mode: z.enum(["create", "adapt"]),
});
export type ThumbnailOptions = z.infer<typeof thumbnailOptionsSchema>;
export type ThumbnailRatio = z.infer<typeof thumbnailRatioSchema>;
