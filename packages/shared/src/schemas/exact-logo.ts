import { z } from "zod";

export const logoPlacementSchema = z.object({
  anchor: z.enum(["top-left", "top-right", "bottom-left", "bottom-right", "center"]),
  widthFraction: z.number().positive().max(1),
  marginFraction: z.number().min(0).max(0.45),
});
export type LogoPlacement = z.infer<typeof logoPlacementSchema>;
