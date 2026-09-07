import { z } from "zod";
import { DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION, videoResolutionSchema } from "./ai-image";
import { mediaReferenceSchema } from "./media-reference";

export const editVideoSchema = z.object({
  projectId: z.string().uuid(),
  prompt: z.string().min(1, "Prompt is required"),
  videoUrl: mediaReferenceSchema,
  inputDuration: z.coerce.number().int().min(3).max(60),
  inputWidth: z.coerce.number().int().positive(),
  inputHeight: z.coerce.number().int().positive(),
  referenceImages: z
    .array(mediaReferenceSchema)
    .max(5, "Maximum 5 reference images allowed")
    .optional(),
  resolution: videoResolutionSchema.default(DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION),
  model: z.literal("happy-horse").default("happy-horse"),
});

export type EditVideo = z.infer<typeof editVideoSchema>;
