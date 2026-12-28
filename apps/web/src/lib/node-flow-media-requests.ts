import {
  angleImageSchema,
  angleOutputSize,
  expandImageSchema,
  type NodeFlowImageDraft,
  type NodeFlowVideoEdit,
  quoteExpandMicroUsd,
  quoteFixedOperationMicroUsd,
  type VideoToolInput,
} from "@repo/shared";
import type { ExpandGeometry } from "@/components/canvas/image-expand-utils";
import {
  buildUpscaleSubmissionSpec,
  type UpscaleDropdownSection,
} from "@/components/canvas/use-toolbar-upscale-utils";
import { quietApi, unwrap } from "@/lib/api";
import { submitGenerationCommand } from "@/lib/generation-command-headers";
import type { FlowImageToolRequest } from "./node-flow-image-operation";
import { resolveNodeFlowImageGeneration } from "./node-flow-image-settings";

export function quoteVideoTool(
  projectId: string,
  videoUrl: string,
  tool: VideoToolInput["tool"],
  signal: AbortSignal,
) {
  return submitGenerationCommand((headers) =>
    unwrap(
      quietApi.api["ai-images"]["edit-video"].quote.$post(
        { json: { projectId, videoUrl, tool } },
        { headers, init: { signal } },
      ),
    ),
  );
}
export function buildVideoEdit(
  choice: { input: VideoToolInput; approvedMicroUsd: number },
  prompt: string,
  refs: string[] = [],
): NodeFlowVideoEdit {
  const input = choice.input;
  return {
    kind: "video-edit",
    approvedMicroUsd: choice.approvedMicroUsd,
    input:
      input.tool === "edit"
        ? { ...input, prompt: prompt.trim(), referenceImages: refs }
        : input.tool === "extend"
          ? { ...input, prompt: prompt.trim() || input.prompt }
          : input,
  };
}

export function distanceToZoom(distance: number) {
  return distance <= 100 ? (150 - distance) / 10 : (200 - distance) / 20;
}

export function buildImageEdit({
  angle,
  operation,
  base,
  geometry,
  prompt,
  option,
  preset,
  billingEnabled,
}: {
  operation:
    | "remove-background"
    | "upscale"
    | "expand"
    | "angle"
    | "relight"
    | "storyboard"
    | "turnaround";
  base: { projectId: string; imageData: string };
  geometry: ExpandGeometry;
  prompt: string;
  option?: UpscaleDropdownSection["options"][number];
  angle?: { horizontal: number; vertical: number; distance: number };
  preset?: { image: NodeFlowImageDraft; prompt: string } | null;
  billingEnabled: boolean;
}): FlowImageToolRequest | null {
  try {
    if (operation === "angle") {
      if (
        !angle ||
        !angleOutputSize({ width: geometry.sourceWidth, height: geometry.sourceHeight })
      )
        return null;
      const input = angleImageSchema.parse({
        ...base,
        horizontal: angle.horizontal,
        vertical: angle.vertical,
        zoom: distanceToZoom(angle.distance),
      });
      return {
        kind: "image-edit",
        operation,
        input,
        approvedMicroUsd: billingEnabled ? quoteFixedOperationMicroUsd("image-angle").microUsd : 0,
      };
    }
    if (preset) {
      const { image, prompt } = preset;
      if (!prompt) return null;
      const approvedMicroUsd = billingEnabled
        ? resolveNodeFlowImageGeneration({ draft: { prompt, image, count: 1 } }, 1).microUsd
        : 0;
      if (approvedMicroUsd == null) return null;
      return { kind: "preset", approvedMicroUsd, input: { ...base, image, prompt } };
    }
    if (operation === "remove-background")
      return {
        kind: "image-edit",
        operation,
        input: base,
        approvedMicroUsd: billingEnabled
          ? quoteFixedOperationMicroUsd("background-remove").microUsd
          : 0,
      };
    if (operation === "expand") {
      const input = { ...base, ...geometry, prompt: prompt.trim() || undefined };
      if (!expandImageSchema.safeParse(input).success) return null;
      return {
        kind: "image-edit",
        operation,
        input,
        approvedMicroUsd: billingEnabled ? quoteExpandMicroUsd(geometry).microUsd : 0,
      };
    }
    if (operation === "upscale" && option && !option.disabled) {
      const approvedMicroUsd = billingEnabled ? option.approvedMicroUsd : 0;
      if (approvedMicroUsd != null)
        return {
          kind: "image-edit",
          operation,
          input: buildUpscaleSubmissionSpec(option.value, base).request,
          approvedMicroUsd,
        };
    }
    return null;
  } catch {
    return null;
  }
}
