import { mediaReferenceSchema } from "@repo/shared";
import type { SubmitGenerationRequest } from "./generation-task-pricing";

export class GenerationInputStagingError extends Error {}

export function getGenerationMediaReferences(input: SubmitGenerationRequest): string[] {
  let references: string[];
  switch (input.type) {
    case "image_generate":
      references = input.request.referenceImages ?? [];
      break;
    case "video_generate":
      references = [
        ...(input.request.referenceImages ?? []),
        ...[input.request.startImage, input.request.endImage].filter(
          (value): value is string => value !== undefined,
        ),
      ];
      break;
    case "video_edit":
      references = [input.request.videoUrl, ...(input.request.referenceImages ?? [])];
      break;
    case "image_inpaint":
      references = [input.request.imageData, input.request.maskData];
      break;
    case "image_decompose":
      references = [input.request.imageUrl];
      break;
    default:
      references = [input.request.imageData];
  }
  const moodboard = input.metadata?.moodboard;
  return [
    ...references,
    ...(moodboard?.sourceReferenceImages ?? []),
    ...(moodboard?.appliedReferenceImages ?? []),
  ];
}

export function validateGenerationMediaReferences(input: SubmitGenerationRequest): void {
  for (const value of getGenerationMediaReferences(input)) {
    if (!mediaReferenceSchema.safeParse(value).success) {
      throw new GenerationInputStagingError(
        "Upload media first; generation commands require HTTPS resource URLs",
      );
    }
  }
}
