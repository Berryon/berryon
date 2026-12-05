import { z } from "zod";

export const generationClearanceReasonSchema = z.enum([
  "paid",
  "purchased",
  "trusted",
  "development",
  "automation",
  "new_account",
  "high_velocity",
]);
export type GenerationClearanceReason = z.infer<typeof generationClearanceReasonSchema>;

export const generationClearanceStatusSchema = z.object({
  exempt: z.boolean(),
  reason: generationClearanceReasonSchema,
  active: z.boolean(),
  expiresAt: z.iso.datetime().nullable(),
});
export type GenerationClearanceStatus = z.infer<typeof generationClearanceStatusSchema>;
