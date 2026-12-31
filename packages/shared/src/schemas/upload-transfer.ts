import { z } from "zod";

export const uploadTransferSchema = z.strictObject({
  bytes: z
    .number()
    .int()
    .positive()
    .max(1024 ** 3),
  kind: z.enum(["image", "video", "audio", "document"]),
  route: z.enum(["relay", "direct"]),
  outcome: z.enum(["ok", "failed"]),
  durationMs: z.number().int().min(0).max(86_400_000),
  relayFailure: z.enum(["stalled", "network", "status"]).optional(),
});

export type UploadTransfer = z.infer<typeof uploadTransferSchema>;
