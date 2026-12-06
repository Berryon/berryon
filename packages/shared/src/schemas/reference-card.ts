import { z } from "zod";

export const referenceIdSchema = z
  .string()
  .min(1)
  .max(512)
  .regex(/^[\w:-]+(?:[./][\w:-]+)*$/u)
  .refine(
    (id) => !/^(?:https?|data|blob|file|s3|r2|ftp):/i.test(id),
    "Use a stable image reference ID.",
  );

export const referenceCardSchema = z.strictObject({
  referenceId: referenceIdSchema,
  what: z.string().trim().min(1).max(240),
  role: z.enum([
    "edit_target",
    "style",
    "layout_or_position",
    "color",
    "identity_asset",
    "product",
    "negative",
    "other",
  ]),
  use: z.string().trim().min(1).max(600),
  avoid: z.string().trim().min(1).max(400).optional(),
  source: z.enum(["user_stated", "agent_inferred"]),
});
export type ReferenceCard = z.infer<typeof referenceCardSchema>;
export const saveReferenceCardSchema = referenceCardSchema.extend({
  expectedRevision: z.number().int().positive().max(2147483647).optional(),
});
