import { z } from "zod";

export const prepareSignupRewardSchema = z.object({
  email: z.string().email().optional(),
  turnstileToken: z.string().min(1).optional(),
});

export type PrepareSignupRewardInput = z.infer<typeof prepareSignupRewardSchema>;
