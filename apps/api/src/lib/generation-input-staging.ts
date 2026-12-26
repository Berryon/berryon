import type { GenerateVideoTaskRequest } from "@repo/shared";
import type { SubmitGenerationRequest } from "./generation-task-pricing";

export function videoImageInputs(request: GenerateVideoTaskRequest): string[] {
  return [
    ...(request.referenceImages ?? []),
    ...(request.startImage === undefined ? [] : [request.startImage]),
    ...(request.endImage === undefined ? [] : [request.endImage]),
  ];
}

export function videoMediaInputs(request: GenerateVideoTaskRequest): string[] {
  return [
    ...(request.referenceImages ?? []),
    ...(request.referenceVideos ?? []),
    ...(request.referenceAudios ?? []),
    ...(request.startImage === undefined ? [] : [request.startImage]),
    ...(request.endImage === undefined ? [] : [request.endImage]),
  ];
}

export function getGenerationMediaReferences(input: SubmitGenerationRequest): string[] {
  let references: string[];
  switch (input.type) {
    case "image_generate":
      references = input.request.referenceImages ?? [];
      break;
    case "video_generate":
      references = videoMediaInputs(input.request);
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
