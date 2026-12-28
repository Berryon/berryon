import {
  type FlowMediaEdit,
  mediaReferenceSchema,
  type NodeFlowDocument,
  type NodeFlowVideoEdit,
  nodeFlowImageEditSchema,
  nodeFlowVideoEditSchema,
  type RequestFlowMediaAction,
} from "@repo/shared";
import type { TFunction } from "i18next";
import {
  buildExpandGeometry,
  EXPAND_RATIO_OPTIONS,
  EXPAND_SCALE_OPTIONS,
} from "@/components/canvas/image-expand-utils";
import { buildUpscaleOptionSections } from "@/components/canvas/use-toolbar-upscale-utils";
import { buildImagePreset } from "@/components/node-flow/image-presets";
import { getImageDimensions } from "./image-assets-helpers";
import { isNodeFlowNodeLocked } from "./node-flow";
import { getFlowAgentNodeRevision } from "./node-flow-agent-graph";
import type { FlowImageToolRequest } from "./node-flow-image-operation";
import { buildImageEdit, buildVideoEdit, quoteVideoTool } from "./node-flow-media-requests";

export interface MediaItem {
  edit: FlowMediaEdit;
  sourceTitle: string;
  title: string;
  request: FlowImageToolRequest | NodeFlowVideoEdit;
}

export interface MediaProposal {
  action: RequestFlowMediaAction;
  items: MediaItem[];
  totalMicroUsd: number | null;
}

const supported = {
  "remove-background": "No parameters.",
  upscale: "factor: image 2 or 4, video 2, 3 or 4 within output size limits.",
  expand: `factor: ${EXPAND_SCALE_OPTIONS.join(", ")}. aspectRatio: ${EXPAND_RATIO_OPTIONS.join(", ")}. Optional prompt up to 2000 characters.`,
  angle: "horizontal: -180 to 180, vertical: -30 to 90.",
  relight: "Optional prompt up to 300 characters.",
  storyboard: "Nine shots. No parameters.",
  turnaround: "Three views. No parameters.",
  extend: "seconds: 2, 3, 5, 8, 10, 15, 20, 30, 45. Optional prompt.",
  edit: "A nonempty prompt up to 4000 characters.",
};

export function mediaSource(
  document: NodeFlowDocument,
  action: RequestFlowMediaAction,
  id: string,
) {
  const node = document.nodes.find((n) => n.id === id);
  if (
    !node?.media ||
    !mediaReferenceSchema.safeParse(node.media.url).success ||
    isNodeFlowNodeLocked(document, id) ||
    getFlowAgentNodeRevision(node) !== action.expectedRevisions[id]
  )
    return null;
  return { ...node, media: node.media };
}

interface MediaOptions {
  t: TFunction<"nodeFlow">;
  billingEnabled: boolean;
  signal: AbortSignal;
  dimensions?: typeof getImageDimensions;
  quote?: typeof quoteVideoTool;
}

async function priceEdit(
  document: NodeFlowDocument,
  action: RequestFlowMediaAction,
  edit: FlowMediaEdit,
  index: number,
  options: MediaOptions,
): Promise<MediaItem | { error: string }> {
  const {
    t,
    billingEnabled,
    signal,
    dimensions = getImageDimensions,
    quote = quoteVideoTool,
  } = options;
  const { projectId } = action;
  const { operation, nodeId, factor, aspectRatio, seconds, horizontal, vertical } = edit;
  const prompt = edit.prompt?.trim() ?? "";
  const source = mediaSource(document, action, nodeId);
  if (!source)
    return {
      error:
        "Source changed, missing, busy or has no media. Use a current image or video with media.",
    };
  const sourceTitle = source.title || t(`media.${source.type}`);
  const invalid = (reason = "Invalid parameters.") => ({
    error: `Edit ${index + 1} (${operation}): ${reason} Supported: ${supported[operation]}`,
  });
  if (
    (factor != null && operation !== "upscale" && operation !== "expand") ||
    (aspectRatio != null && operation !== "expand") ||
    (seconds != null && operation !== "extend") ||
    ((horizontal != null || vertical != null) && operation !== "angle") ||
    (prompt && !["relight", "expand", "edit", "extend"].includes(operation))
  )
    return invalid();
  const url = source.media.url;
  try {
    if (
      source.type === "video" &&
      (operation === "edit" || operation === "extend" || operation === "upscale")
    ) {
      if (operation === "edit" && !prompt) return invalid();
      const { choices } = await quote(projectId, url, operation, signal);
      const choice = choices.find(
        ({ input }) =>
          input.projectId === projectId &&
          input.videoUrl === url &&
          input.tool === operation &&
          (input.tool !== "extend" || input.seconds === (seconds ?? 5)) &&
          (input.tool !== "upscale" || input.factor === (factor ?? 2)),
      );
      if (!choice)
        return invalid(
          `This clip allows: ${choices.map(({ input }) => (input.tool === "extend" ? input.seconds : input.tool === "upscale" ? input.factor : "edit")).join(", ") || "none"}.`,
        );
      const parsed = nodeFlowVideoEditSchema.safeParse(buildVideoEdit(choice, prompt));
      if (!parsed.success) return invalid();
      const input = parsed.data.input;
      const suffix =
        input.tool === "extend"
          ? ` +${input.seconds}s`
          : input.tool === "upscale"
            ? ` ${input.factor}×`
            : "";
      return {
        edit,
        sourceTitle,
        title: t(`videoTools.${operation}`) + suffix,
        request: parsed.data,
      };
    }
    if (source.type !== "image" || operation === "edit" || operation === "extend")
      return {
        error:
          "Wrong source type. Supported: video extend, edit, upscale; image remove-background, upscale, expand, angle, relight, storyboard, turnaround.",
      };
    const scale = EXPAND_SCALE_OPTIONS.find(
      (v) => Number(v) === (operation === "expand" ? (factor ?? 1.5) : 1.5),
    );
    const ratio = EXPAND_RATIO_OPTIONS.find((v) => v === (aspectRatio ?? "original"));
    if (
      !scale ||
      !ratio ||
      Math.abs(horizontal ?? 0) > 180 ||
      (vertical ?? 0) < -30 ||
      (vertical ?? 0) > 90 ||
      (operation === "relight" && prompt.length > 300)
    )
      return invalid();
    const dims = await dimensions(url);
    const geometry = buildExpandGeometry(dims, ratio, scale);
    const choices =
      operation === "upscale"
        ? buildUpscaleOptionSections({
            dims,
            t: (key) => key,
            costLabel: billingEnabled ? String : undefined,
          }).flatMap((s) => s.options)
        : [];
    const option = choices.find((o) => o.value === `seedvr-x${factor ?? 2}`);
    const preset =
      operation === "upscale" ||
      operation === "remove-background" ||
      operation === "expand" ||
      operation === "angle"
        ? null
        : buildImagePreset(operation, t, {
            description: prompt,
          });
    const request = buildImageEdit({
      operation,
      base: { projectId, imageData: url },
      geometry,
      prompt,
      option,
      preset,
      angle:
        operation === "angle"
          ? { horizontal: horizontal ?? 45, vertical: vertical ?? 0, distance: 100 }
          : undefined,
      billingEnabled,
    });
    if (
      !request ||
      (request.kind === "image-edit" && !nodeFlowImageEditSchema.safeParse(request).success)
    )
      return invalid("Unsupported settings or image size.");
    const suffix =
      operation === "upscale"
        ? ` ${factor ?? 2}×`
        : operation === "expand"
          ? ` ${scale}×${aspectRatio && ratio !== "original" ? ` ${ratio}` : ""}`
          : operation === "angle"
            ? ` ${horizontal ?? 45}° / ${vertical ?? 0}°`
            : "";
    return { edit, sourceTitle, title: t(`aiEdit.${operation}`) + suffix, request };
  } catch {
    return invalid("Could not read or price the media.");
  }
}

export async function prepareFlowMedia(
  document: NodeFlowDocument,
  action: RequestFlowMediaAction,
  options: MediaOptions,
): Promise<MediaProposal | { error: string }> {
  const { signal, billingEnabled } = options;
  const interrupted = { error: "Media quote was interrupted. No edits were requested." };
  if (signal.aborted) return interrupted;
  let stop: () => void;
  const promise = new Promise<null>((resolve) => {
    stop = () => resolve(null);
    signal.addEventListener("abort", stop, { once: true });
  });
  const results = await Promise.race([
    promise,
    Promise.all(
      action.edits.map((edit, index) => priceEdit(document, action, edit, index, options)),
    ),
  ]).finally(() => signal.removeEventListener("abort", stop));
  if (!results || signal.aborted) return interrupted;
  const items: MediaItem[] = [];
  for (const item of results) {
    if ("error" in item) return item;
    items.push(item);
  }
  const totalMicroUsd = billingEnabled
    ? items.reduce((sum, item) => sum + item.request.approvedMicroUsd, 0)
    : null;
  if (totalMicroUsd !== null && !Number.isSafeInteger(totalMicroUsd))
    return { error: "The total price is unavailable." };
  return { action, items, totalMicroUsd };
}
