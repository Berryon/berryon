import { z } from "zod";
export const renderTemplateSchema = z.enum([
  "fit",
  "cutout-white",
  "product-scene",
  "product-claim",
  "print-tote",
  "print-mug",
  "print-box",
  "carousel",
  "campaign",
]);
export const deliverableRenderSchema = z.strictObject({
  template: renderTemplateSchema,
  revision: z.enum(["1", "2"]),
  width: z.int().min(32).max(4096),
  height: z.int().min(32).max(4096),
  overlayUrl: z.url().max(4096).optional(),
  text: z.array(z.string().min(1).max(2000)).max(8),
  color: z
    .string()
    .regex(/^#[a-f0-9]{6}$/i)
    .optional(),
});
export type DeliverableRender = z.infer<typeof deliverableRenderSchema>;
