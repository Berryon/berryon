import { z } from "zod";
import { mediaReferenceSchema } from "./media-reference";
import { type NodeFlowDocument, nodeFlowDocumentSchema } from "./node-flow";

/**
 * Flow showcases: finished node canvases published as templates.
 *
 * Unlike `flowTemplatePayloadSchema` (a small reusable slice), a showcase is a snapshot of a
 * whole flow document — nodes with their generated media, edges, groups and the timeline — plus
 * the exported film. "Use template" clones the snapshot into a new project for the caller.
 */

/** `admin`: only admins can list, open or clone it. `public`: every signed-in user can. */
export const flowShowcaseVisibilitySchema = z.enum(["admin", "public"]);
export type FlowShowcaseVisibility = z.infer<typeof flowShowcaseVisibilitySchema>;

export const FLOW_SHOWCASE_LOCALES = ["en", "zh-CN"] as const;
export type FlowShowcaseLocale = (typeof FLOW_SHOWCASE_LOCALES)[number];

export const MAX_FLOW_SHOWCASE_LEARN_POINTS = 5;

/** Card and detail copy for one locale. */
export const flowShowcaseCopySchema = z.strictObject({
  title: z.string().trim().min(1).max(80),
  /** One-sentence story hook shown on the card. */
  logline: z.string().trim().min(1).max(240),
  /** Art style label, e.g. "Felt stop-motion". */
  style: z.string().trim().min(1).max(60),
  /** What opening this canvas teaches, e.g. "Character sheet wired into every shot". */
  learnPoints: z.array(z.string().trim().min(1).max(140)).max(MAX_FLOW_SHOWCASE_LEARN_POINTS),
});
export type FlowShowcaseCopy = z.infer<typeof flowShowcaseCopySchema>;

/** English copy is required; other locales fall back to it. */
export const flowShowcaseLocalizedCopySchema = z.strictObject({
  en: flowShowcaseCopySchema,
  "zh-CN": flowShowcaseCopySchema.optional(),
});
export type FlowShowcaseLocalizedCopy = z.infer<typeof flowShowcaseLocalizedCopySchema>;

/** Pick the copy for a UI locale, falling back to English. */
export function resolveFlowShowcaseCopy(
  copy: FlowShowcaseLocalizedCopy,
  locale: string,
): FlowShowcaseCopy {
  return (locale === "zh-CN" ? copy["zh-CN"] : undefined) ?? copy.en;
}

const flowShowcaseMetaFields = {
  copy: flowShowcaseLocalizedCopySchema,
  /** Exported film (mp4/webm) the card plays. */
  filmUrl: mediaReferenceSchema,
  /** Poster frame shown before the film plays. */
  coverUrl: mediaReferenceSchema,
  runtimeSeconds: z.number().int().min(1).max(3600),
  aspectRatio: z.string().trim().min(3).max(8),
  visibility: flowShowcaseVisibilitySchema,
  sortOrder: z.number().int().min(-1_000_000).max(1_000_000),
};

export const flowShowcaseSummarySchema = z.strictObject({
  id: z.uuid(),
  ...flowShowcaseMetaFields,
  nodeCount: z.number().int().min(1),
  /** Counts by node type, for the "how it is built" line on the card. */
  nodeTypeCounts: z.strictObject({
    text: z.number().int().min(0),
    image: z.number().int().min(0),
    video: z.number().int().min(0),
    audio: z.number().int().min(0),
    playlist: z.number().int().min(0),
  }),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type FlowShowcaseSummary = z.infer<typeof flowShowcaseSummarySchema>;

export const flowShowcaseDetailSchema = flowShowcaseSummarySchema.extend({
  document: nodeFlowDocumentSchema,
});
export type FlowShowcaseDetail = z.infer<typeof flowShowcaseDetailSchema>;

export const listFlowShowcasesSchema = z.strictObject({});
export const getFlowShowcaseSchema = z.strictObject({ id: z.uuid() });

/** Clone a showcase into a new flow project owned by the caller. */
export const useFlowShowcaseSchema = z.strictObject({ id: z.uuid() });
export const useFlowShowcaseResultSchema = z.strictObject({ projectId: z.uuid() });
export type UseFlowShowcaseResult = z.infer<typeof useFlowShowcaseResultSchema>;

/** Admin: snapshot one of the admin's own flow projects as a showcase. */
export const publishFlowShowcaseSchema = z.strictObject({
  projectId: z.uuid(),
  copy: flowShowcaseMetaFields.copy,
  filmUrl: flowShowcaseMetaFields.filmUrl,
  coverUrl: flowShowcaseMetaFields.coverUrl,
  runtimeSeconds: flowShowcaseMetaFields.runtimeSeconds,
  aspectRatio: flowShowcaseMetaFields.aspectRatio,
  visibility: z.literal("admin").default("admin"),
  sortOrder: flowShowcaseMetaFields.sortOrder.default(0),
});
export type PublishFlowShowcaseInput = z.input<typeof publishFlowShowcaseSchema>;

/** Admin: edit card fields; `resnapshotProjectId` replaces the stored document. */
export const updateFlowShowcaseSchema = z.strictObject({
  id: z.uuid(),
  copy: flowShowcaseMetaFields.copy.optional(),
  filmUrl: flowShowcaseMetaFields.filmUrl.optional(),
  coverUrl: flowShowcaseMetaFields.coverUrl.optional(),
  runtimeSeconds: flowShowcaseMetaFields.runtimeSeconds.optional(),
  aspectRatio: flowShowcaseMetaFields.aspectRatio.optional(),
  visibility: flowShowcaseVisibilitySchema.optional(),
  sortOrder: flowShowcaseMetaFields.sortOrder.optional(),
  resnapshotProjectId: z.uuid().optional(),
});
export type UpdateFlowShowcaseInput = z.infer<typeof updateFlowShowcaseSchema>;

export const deleteFlowShowcaseSchema = z.strictObject({ id: z.uuid() });

/**
 * Showcases and clones discard runs that reference the publisher's tasks and preserve node media,
 * prompts, params, edges, groups, stacks and timeline. Clear the saved viewport so the page can
 * fit the contents on open when viewportInitialized is false.
 */
export function toFlowShowcaseDocument(document: NodeFlowDocument): NodeFlowDocument {
  return {
    ...document,
    viewportInitialized: false,
    runs: [],
    nodes: document.nodes.map((node) => {
      const { resultHistory: _history, resultPreview: _preview, ...rest } = node;
      return { ...rest, origin: null };
    }),
  };
}

export function mapFlowMedia(document: NodeFlowDocument, map: (url: string) => string) {
  const result = structuredClone(document);
  for (const node of result.nodes) {
    if (node.media) node.media.url = map(node.media.url);
    if (node.imageDisplayMetadata)
      node.imageDisplayMetadata.url = map(node.imageDisplayMetadata.url);
    for (const part of node.draft.promptParts ?? []) {
      if (part.type !== "asset") continue;
      part.media.url = map(part.media.url);
      if (part.previewUrl) part.previewUrl = map(part.previewUrl);
    }
  }
  for (const shot of result.timeline?.shots ?? []) {
    if (shot.voiceoverUrl) shot.voiceoverUrl = map(shot.voiceoverUrl);
  }
  const audio = result.timeline?.audio;
  if (audio?.musicUrl) audio.musicUrl = map(audio.musicUrl);
  return result;
}

export type SharedFlowNode = Pick<
  NodeFlowDocument["nodes"][number],
  "id" | "type" | "position" | "title" | "text" | "size"
> & {
  prompt: string;
  negativePrompt?: string;
  media: string | null;
  references: { title: string; media: string | null }[];
};

export type SharedFlow = {
  name: string;
  allowCopy: boolean;
  nodes: SharedFlowNode[];
  edges: NodeFlowDocument["edges"];
};
