import { z } from "zod";

export const adminIpBlockInputSchema = z.object({
  ipAddress: z
    .string()
    .trim()
    .pipe(z.union([z.ipv4(), z.ipv6()])),
});

export type AdminIpBlockInput = z.infer<typeof adminIpBlockInputSchema>;
