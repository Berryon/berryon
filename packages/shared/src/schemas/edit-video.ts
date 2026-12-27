import { z } from "zod";
import { DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION, videoResolutionSchema } from "./ai-image";
import { mediaReferenceSchema } from "./media-reference";

const happyHorseSchema = z.object({
  projectId: z.guid(),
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

export const VIDEO_UPSCALE_MODEL = "fal-ai/seedvr/upscale/video";
const clip = happyHorseSchema
  .pick({ projectId: true, videoUrl: true, inputWidth: true, inputHeight: true })
  .extend({
    inputDuration: z.number().positive().max(45),
    frames: z.number().int().positive(),
    prompt: z.string().trim().min(1).max(4000),
  });
const happyWan = clip.extend({ model: z.literal("happywan"), resolution: z.literal("720p") });
export const videoToolSchema = z.discriminatedUnion("tool", [
  happyWan.extend({
    tool: z.literal("edit"),
    referenceImages: z.array(mediaReferenceSchema).max(5).optional(),
  }),
  happyWan.extend({
    tool: z.literal("extend"),
    seconds: z.number().int().min(2).max(45),
    referenceImages: z.never().optional(),
  }),
  clip.extend({
    tool: z.literal("upscale"),
    model: z.literal(VIDEO_UPSCALE_MODEL),
    factor: z.union([z.literal(2), z.literal(3), z.literal(4)]),
    resolution: z.literal("2x").or(z.literal("3x")).or(z.literal("4x")),
    referenceImages: z.never().optional(),
  }),
]);
export type VideoToolInput = z.infer<typeof videoToolSchema>;
export const editVideoSchema = z.union([videoToolSchema, happyHorseSchema]);
export function videoEditDuration(input: EditVideo) {
  return "seconds" in input ? input.seconds : input.inputDuration;
}
export type EditVideo = z.infer<typeof editVideoSchema>;
