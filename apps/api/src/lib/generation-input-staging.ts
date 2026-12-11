import type { SubmitGenerationRequest } from "./generation-task-pricing";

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
      references = [
        input.request.imageData,
        input.request.maskData,
        ...(input.request.referenceImages ?? []),
      ];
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
    ...(input.metadata?.exactLogo ? [input.metadata.exactLogo.logoUrl] : []),
    ...(moodboard?.sourceReferenceImages ?? []),
    ...(moodboard?.appliedReferenceImages ?? []),
  ];
}
