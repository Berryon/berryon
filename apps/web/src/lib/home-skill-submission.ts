import { mediaReferenceSchema } from "@repo/shared";
import { z } from "zod";

const reference = z.object({ resource: mediaReferenceSchema, mediaType: z.string().max(80) });
export const homeSubmissionSchema = z.object({
  clientSubmissionId: z.uuid(),
  catalogVersion: z.string().min(1).max(128).optional(),
  roleBindings: z
    .record(z.string(), z.array(z.union([z.string().max(10000), reference])).max(32))
    .optional(),
  direction: z.string().max(4000).optional(),
  quoteToken: z.string().min(1).max(8192).optional(),
});
export type HomeSubmission = z.infer<typeof homeSubmissionSchema>;
