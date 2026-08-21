import { z } from "zod";

export const adminIpBlockInputSchema = z.object({
  ipAddress: z.string().trim().ip(),
});

export type AdminIpBlockInput = z.infer<typeof adminIpBlockInputSchema>;
