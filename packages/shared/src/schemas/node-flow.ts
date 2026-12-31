import { z } from "zod";
import { videoToolSchema } from "./edit-video";
import { nodeFlowAudioDraftSchema } from "./node-flow-audio";

export { MAX_NODE_FLOW_PROMPT_LENGTH } from "./node-flow-base";

import {
  angleImageSchema,
  expandImageSchema,
  generateImageSchema,
  inpaintImageSchema,
  removeBackgroundSchema,
  upscaleImageSchema,
  videoAspectRatioSchema,
  videoInputModeSchema,
  videoResolutionSchema,
} from "./ai-image";
import {
  MAX_NODE_FLOW_PROMPT_LENGTH,
  NODE_FLOW_FORMAT,
  type NodeFlowMedia,
  type NodeFlowRun,
  nodeFlowMediaSchema,
  nodeFlowPositionSchema,
  nodeFlowRevisionSchema,
  nodeFlowRunSchema,
  nodeFlowSerializedSize,
  nodeFlowViewportSchema,
} from "./node-flow-base";
import { type LegacyNodeFlowDocument, legacyNodeFlowDocumentSchema } from "./node-flow-legacy";
import {
  MAX_NODE_FLOW_FILM_COMMENTS,
  nodeFlowFilmCommentSchema,
  nodeFlowFilmLiveSchema,
  nodeFlowFilmTranslationsSchema,
} from "./node-flow-live";
import { nodeFlowShotTableSchema } from "./node-flow-shots";
import { storedVideoModelSchema } from "./video-model-catalog";

export { NODE_FLOW_FORMAT, type NodeFlowMedia, type NodeFlowRun } from "./node-flow-base";
export {
  createLegacyNodeFlowDocument,
  type LegacyNodeFlowDocument,
  legacyNodeFlowDocumentSchema,
} from "./node-flow-legacy";

export const nodeFlowImageDraftSchema = z.strictObject({
  model: generateImageSchema.shape.model.removeDefault(),
  imageSize: generateImageSchema.shape.imageSize.removeDefault(),
  aspectRatio: generateImageSchema.shape.aspectRatio.removeDefault(),
  quality: generateImageSchema.shape.quality,
  width: generateImageSchema.shape.width,
  height: generateImageSchema.shape.height,
  midjourneyOptions: generateImageSchema.shape.midjourneyOptions.unwrap().strict().optional(),
  negativePrompt: z.string().max(MAX_NODE_FLOW_PROMPT_LENGTH).optional(),
});
export type NodeFlowImageDraft = z.infer<typeof nodeFlowImageDraftSchema>;

export const NODE_FLOW_MAX_DRAFT_SECONDS = 45;

export const nodeFlowVideoDraftSchema = z.strictObject({
  model: storedVideoModelSchema,
  mode: z.enum(["text", "first-frame", "start-end", "reference"]),
  duration: z.number().int().min(1).max(NODE_FLOW_MAX_DRAFT_SECONDS),
  aspectRatio: videoAspectRatioSchema,
  resolution: videoResolutionSchema.optional(),
  /** VI05: only meaningful for models whose provider exposes an audio toggle. */
  audio: z.boolean().optional(),
});
export type NodeFlowVideoDraft = z.infer<typeof nodeFlowVideoDraftSchema>;

const nodeIdSchema = z.string().min(1).max(128);
export type NodeFlowNodeId = z.infer<typeof nodeIdSchema>;
export const nodeFlowPromptPartSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("text"), text: z.string().max(MAX_NODE_FLOW_PROMPT_LENGTH) }),
  z.strictObject({ type: z.literal("reference"), nodeId: nodeIdSchema }),
  z.strictObject({ type: z.literal("image-slot"), number: z.number().int().min(1).max(50) }),
  z.strictObject({
    type: z.literal("asset"),
    assetId: z.uuid(),
    title: z.string().max(255),
    media: nodeFlowMediaSchema.omit({ id: true }),
    previewUrl: nodeFlowMediaSchema.shape.url.optional(),
  }),
]);
export type NodeFlowPromptPart = z.infer<typeof nodeFlowPromptPartSchema>;
const nodeFlowPromptPartsSchema = z
  .array(nodeFlowPromptPartSchema)
  .max(1_000)
  .refine(
    (parts) =>
      parts.reduce((length, part) => length + (part.type === "text" ? part.text.length : 0), 0) <=
      MAX_NODE_FLOW_PROMPT_LENGTH,
    "Prompt text exceeds 12000 characters",
  );
export const NODE_FLOW_PIN_COLORS = [
  "yellow",
  "blue",
  "green",
  "pink",
  "purple",
  "orange",
] as const;
export const nodeFlowPinColorSchema = z.enum(NODE_FLOW_PIN_COLORS);
export type NodeFlowPinColor = z.infer<typeof nodeFlowPinColorSchema>;
export const nodeFlowNodePinSchema = z.strictObject({ color: nodeFlowPinColorSchema });
export type NodeFlowNodePin = z.infer<typeof nodeFlowNodePinSchema>;

export const NODE_FLOW_GROUP_COLORS = ["blue", "green", "amber", "rose", "violet"] as const;
export const nodeFlowGroupColorSchema = z.enum(NODE_FLOW_GROUP_COLORS);
export type NodeFlowGroupColor = z.infer<typeof nodeFlowGroupColorSchema>;

/**
 * A named, colored group of existing nodes (OR03/OR05). Groups are a flat document-level slice:
 * membership is exclusive (a node belongs to at most one group) and requires at least two nodes,
 * so the group frame always has a visible extent.
 */
export const nodeFlowGroupSchema = z.strictObject({
  id: nodeIdSchema,
  title: z.string().trim().min(1).max(120),
  nodeIds: z.array(nodeIdSchema).min(2).max(50),
  color: nodeFlowGroupColorSchema,
});
export type NodeFlowGroup = z.infer<typeof nodeFlowGroupSchema>;

export const NODE_FLOW_STACK_MIN_MEMBERS = 2;
export const NODE_FLOW_STACK_MAX_MEMBERS = 50;

/**
 * A collapsed collection of existing nodes (OR08/OR11). Stacks are a flat document-level slice:
 * a node belongs to at most one group or stack, and two members are required so the stacked card
 * always has something to show. `title` is optional content supplied by the UI; `collapsed`
 * defaults to collapsed when omitted.
 */
export const nodeFlowStackSchema = z.strictObject({
  id: nodeIdSchema,
  title: z.string().trim().max(120).optional(),
  nodeIds: z.array(nodeIdSchema).min(NODE_FLOW_STACK_MIN_MEMBERS).max(NODE_FLOW_STACK_MAX_MEMBERS),
  collapsed: z.boolean().optional(),
});
export type NodeFlowStack = z.infer<typeof nodeFlowStackSchema>;

/**
 * Optional for older documents. Persists exact shot order, trims, narration, transitions and
 * soundtrack. Shots reference existing video nodes and may cover a subset. Once a timeline
 * exists, add new video nodes to it explicitly.
 */
export const NODE_FLOW_SHOT_SIZES = [
  "wide",
  "medium",
  "close-up",
  "extreme-close-up",
  "detail",
  "other",
] as const;

export const nodeFlowTimelineShotSchema = z.strictObject({
  nodeId: nodeIdSchema,
  trimStart: z.number().finite().min(0).optional(),
  trimEnd: z.number().finite().positive().optional(),
  /** Subtitle/burn-in narration; optional so pre-subtitle timelines keep parsing. */
  narration: z.string().max(300).optional(),
  /** Uploaded voiceover audio for this shot (real voice); optional for older timelines. */
  voiceoverUrl: z.string().min(1).max(2048).optional(),
  voiceoverName: z.string().min(1).max(120).optional(),
  /**
   * Binds the shot's voiceover to a canvas audio node (e.g. TTS narration); the web layer resolves
   * the node's current media at plan/export time. When set it replaces voiceoverUrl/voiceoverName.
   */
  voiceoverNodeId: nodeIdSchema.optional(),
  /** Editable storyboard metadata; optional so pre-storyboard timelines keep parsing. */
  shotSize: z.enum(NODE_FLOW_SHOT_SIZES).optional(),
  dialogue: z.string().max(500).optional(),
  comments: z.array(nodeFlowFilmCommentSchema).max(MAX_NODE_FLOW_FILM_COMMENTS).optional(),
  translations: nodeFlowFilmTranslationsSchema.optional(),
});
export type NodeFlowTimelineShot = z.infer<typeof nodeFlowTimelineShotSchema>;

export const NODE_FLOW_MUSIC_TRACKS = ["none", "rain-ambient", "soft-pulse", "night-air"] as const;

/**
 * Soundtrack settings for the whole timeline (P0 #2b). All fields are optional so timelines
 * persisted before the audio contract keep parsing; the web timeline layer fills defaults.
 */
export const nodeFlowTimelineAudioSchema = z.strictObject({
  musicTrack: z.enum(NODE_FLOW_MUSIC_TRACKS).optional(),
  musicVolume: z.number().min(0).max(1).optional(),
  shotAudioVolume: z.number().min(0).max(1).optional(),
  duckMusic: z.boolean().optional(),
  /** Uploaded custom music replacing the bundled loop; optional for older timelines. */
  musicUrl: z.string().min(1).max(2048).optional(),
  musicName: z.string().min(1).max(120).optional(),
  musicNodeId: nodeIdSchema.optional(),
});
export type NodeFlowTimelineAudio = z.infer<typeof nodeFlowTimelineAudioSchema>;

/**
 * Film export resolution: the short side of the exported frame. The long side follows the film's
 * aspect ratio, so 720p is 1280x720 for 16:9 and 720x1280 for 9:16.
 */
export const NODE_FLOW_FILM_QUALITIES = ["1080p", "720p"] as const;
export const nodeFlowFilmQualitySchema = z.enum(NODE_FLOW_FILM_QUALITIES);
export type NodeFlowFilmQuality = z.infer<typeof nodeFlowFilmQualitySchema>;

export const nodeFlowTimelineSchema = z.strictObject({
  shots: z.array(nodeFlowTimelineShotSchema).min(1).max(100),
  transition: z.enum(["cut", "fade"]),
  audio: nodeFlowTimelineAudioSchema.optional(),
  captions: z.boolean().optional(),
  /** Export resolution chosen in the timeline; absent means the default (1080p). */
  exportQuality: nodeFlowFilmQualitySchema.optional(),
  live: nodeFlowFilmLiveSchema.optional(),
});
export type NodeFlowTimeline = z.infer<typeof nodeFlowTimelineSchema>;

/**
 * Playlist node (D08): an ordered timeline of existing video clips that can be trimmed, reordered
 * and split without touching the source nodes. Clips reference video nodes; each window keeps a
 * forward, finite trim range so the film exporter can render the list directly.
 */
export const nodeFlowPlaylistClipSchema = z
  .strictObject({
    nodeId: nodeIdSchema,
    trimStart: z.number().finite().min(0),
    trimEnd: z.number().finite().positive(),
  })
  .refine((clip) => clip.trimEnd > clip.trimStart, {
    message: "Playlist clip trim must end after it starts",
    path: ["trimEnd"],
  });
export type NodeFlowPlaylistClip = z.infer<typeof nodeFlowPlaylistClipSchema>;

export const nodeFlowPlaylistSchema = z.strictObject({
  clips: z.array(nodeFlowPlaylistClipSchema).max(100),
  /** Export resolution chosen in the playlist editor; absent means the default (1080p). */
  exportQuality: nodeFlowFilmQualitySchema.optional(),
});
export type NodeFlowPlaylist = z.infer<typeof nodeFlowPlaylistSchema>;

export const MAX_NODE_FLOW_RESULT_BATCHES = 3;
// Each node can retain three batches, plus an independently selected origin and a live/latest run.
export const MAX_NODE_FLOW_RUNS = 200 * (MAX_NODE_FLOW_RESULT_BATCHES + 2);

export const nodeFlowNodeSchema = z.strictObject({
  id: nodeIdSchema,
  type: z.enum(["image", "video", "text", "audio", "playlist"]),
  position: nodeFlowPositionSchema,
  size: z
    .strictObject({
      width: z.number().positive().max(10_000),
      height: z.number().positive().max(10_000),
    })
    .optional(),
  title: z.string().max(200),
  text: z.string().max(MAX_NODE_FLOW_PROMPT_LENGTH).optional(),
  shots: nodeFlowShotTableSchema.optional(),
  media: nodeFlowMediaSchema.nullable(),
  /** Only present on playlist nodes: the ordered, trimmed clip list. */
  playlist: nodeFlowPlaylistSchema.optional(),
  // Optional pin marker (OR13): color tag persisted with the node; null/omitted means unpinned.
  pin: nodeFlowNodePinSchema.nullable().optional(),
  userResized: z.boolean().optional(),
  imageDisplayMetadata: z
    .strictObject({
      url: nodeFlowMediaSchema.shape.url,
      width: z.number().int().positive().max(100_000),
      height: z.number().int().positive().max(100_000),
    })
    .optional(),
  draft: z.strictObject({
    prompt: z.string().max(MAX_NODE_FLOW_PROMPT_LENGTH),
    promptParts: nodeFlowPromptPartsSchema.optional(),
    count: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    image: nodeFlowImageDraftSchema.optional(),
    video: nodeFlowVideoDraftSchema.optional(),
    audio: nodeFlowAudioDraftSchema.optional(),
  }),
  origin: z.strictObject({ runId: z.uuid(), mediaId: z.string().min(1).max(256) }).nullable(),
  resultPreview: z
    .strictObject({ runId: z.uuid(), mediaId: z.string().min(1).max(256) })
    .optional(),
  resultHistory: z
    .array(
      z.strictObject({
        runId: z.uuid(),
        mediaIds: z
          .array(z.string().min(1).max(256))
          .min(1)
          .max(4)
          .refine((ids) => new Set(ids).size === ids.length, "Batch media IDs must be unique"),
      }),
    )
    .max(MAX_NODE_FLOW_RESULT_BATCHES)
    .refine(
      (batches) => new Set(batches.map((batch) => batch.runId)).size === batches.length,
      "History run IDs must be unique",
    )
    .optional(),
});
export type NodeFlowNode = z.infer<typeof nodeFlowNodeSchema>;

const editFields = {
  kind: z.literal("image-edit"),
  approvedMicroUsd: z.number().int().nonnegative(),
};
export const nodeFlowImageEditSchema = z.discriminatedUnion("operation", [
  z.strictObject({
    ...editFields,
    operation: z.literal("remove-background"),
    input: removeBackgroundSchema.strict(),
  }),
  z.strictObject({
    ...editFields,
    operation: z.literal("upscale"),
    input: upscaleImageSchema.strict(),
  }),
  z.strictObject({
    ...editFields,
    operation: z.literal("angle"),
    input: angleImageSchema.strict(),
  }),
  z.strictObject({
    ...editFields,
    operation: z.literal("expand"),
    input: expandImageSchema.strict(),
  }),
  z.strictObject({
    ...editFields,
    operation: z.enum(["repaint", "erase"]),
    input: inpaintImageSchema
      .strict()
      .extend({ prompt: z.string().trim().min(1).max(MAX_NODE_FLOW_PROMPT_LENGTH) }),
  }),
]);
export type NodeFlowImageEdit = z.infer<typeof nodeFlowImageEditSchema>;

export const nodeFlowVideoEditSchema = z.strictObject({
  kind: z.literal("video-edit"),
  approvedMicroUsd: editFields.approvedMicroUsd,
  input: videoToolSchema,
});
export type NodeFlowVideoEdit = z.infer<typeof nodeFlowVideoEditSchema>;
export function nodeFlowRunMediaType(run: NodeFlowRunRecord) {
  return run.request.kind === "video" || run.request.kind === "video-edit" ? "video" : "image";
}

const nodeFlowSubmissionSchema = nodeFlowRunSchema.extend({
  request: z.union([
    nodeFlowRunSchema.shape.request,
    nodeFlowImageEditSchema,
    nodeFlowVideoEditSchema,
  ]),
  nodeId: nodeIdSchema,
  stateVersion: z.number().int().nonnegative().optional(),
  promptParts: nodeFlowPromptPartsSchema.optional(),
  inputs: z
    .array(
      z.strictObject({
        nodeId: nodeIdSchema,
        media: nodeFlowMediaSchema,
        mediaType: z.enum(["image", "video", "audio"]).optional(),
      }),
    )
    .max(70),
  textInputs: z
    .array(
      z.strictObject({
        nodeId: nodeIdSchema,
        text: z.string().max(MAX_NODE_FLOW_PROMPT_LENGTH),
      }),
    )
    .max(50)
    .optional(),
});
export type NodeFlowSubmission = z.infer<typeof nodeFlowSubmissionSchema>;

// Finished takes need editable settings and local prompt parts for Select/Apply. They never
// submit again. Retain projectId for PATCH ownership checks but drop the resolved prompt and inputs.
const nodeFlowFinishedRunSchema = nodeFlowSubmissionSchema.extend({
  status: z.enum(["succeeded", "failed", "cancelled"]),
  results: z
    .array(
      nodeFlowRunSchema.shape.results.element.pick({
        mediaId: true,
        mediaType: true,
        url: true,
        width: true,
        height: true,
      }),
    )
    .max(4),
  inputs: z.tuple([]),
  cancelRequestedAt: z.never().optional(),
  textInputs: z.never().optional(),
  request: z.discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("image"),
      input: nodeFlowImageDraftSchema.extend({
        projectId: z.guid(),
        numberOfImages: z.number().int().min(1).max(4),
        referenceCount: z.number().int().min(0).max(120).optional(),
      }),
    }),
    z.strictObject({
      kind: z.literal("video"),
      input: nodeFlowVideoDraftSchema.omit({ mode: true }).extend({
        projectId: z.guid(),
        videoInputMode: videoInputModeSchema.optional(),
      }),
    }),
  ]),
});
export type NodeFlowFinishedRun = z.infer<typeof nodeFlowFinishedRunSchema>;

export function isNodeFlowSubmission(run: NodeFlowRunRecord): run is NodeFlowSubmission {
  return run.request.kind === "image-edit" || "prompt" in run.request.input;
}

/** Freeze linked image mentions as slots before discarding the potentially large input graph. */
export function compactNodeFlowRun(run: NodeFlowSubmission): NodeFlowRunRecord {
  const { status, id, nodeId, taskId, error, errorCode, stateVersion } = run;
  if (status !== "succeeded" && status !== "failed" && status !== "cancelled") return run;
  const results = (status === "succeeded" ? run.results : []).map(
    ({ mediaId, mediaType, url, width, height }) => ({
      mediaId,
      mediaType,
      url,
      ...(width !== undefined && { width }),
      ...(height !== undefined && { height }),
    }),
  );
  if (run.request.kind === "image-edit" || run.request.kind === "video-edit") {
    const { cancelRequestedAt: _cancel, ...edit } = run;
    return { ...edit, results };
  }
  const imageSlots = new Map<string, number>();
  const urls = new Map<string, number>();
  for (const input of run.inputs) {
    if (input.mediaType && input.mediaType !== "image") continue;
    const slot = urls.get(input.media.url) ?? urls.size + 1;
    urls.set(input.media.url, slot);
    imageSlots.set(input.nodeId, slot);
  }
  const promptParts =
    status === "succeeded" && results.length
      ? (run.promptParts?.map((part): NodeFlowPromptPart => {
          if (part.type !== "reference") return part;
          const number = imageSlots.get(part.nodeId);
          return number ? { type: "image-slot", number } : part;
        }) ?? [{ type: "text" as const, text: run.request.input.prompt }])
      : undefined;
  const base = {
    id,
    nodeId,
    taskId,
    error,
    results,
    ...(stateVersion !== undefined && { stateVersion }),
    ...(errorCode && { errorCode }),
    ...(promptParts && { promptParts }),
  };
  if (run.request.kind === "video") {
    const {
      model,
      duration,
      aspectRatio,
      resolution,
      audio,
      videoInputMode,
      startImage,
      endImage,
      referenceImages,
    } = run.request.input;
    const mode =
      videoInputMode ??
      (endImage
        ? "start-end"
        : startImage
          ? "first-frame"
          : referenceImages?.length
            ? "reference"
            : undefined);
    return {
      ...base,
      status,
      inputs: [],
      request: {
        kind: "video",
        input: {
          projectId: run.request.input.projectId,
          model,
          duration,
          aspectRatio,
          ...(mode && { videoInputMode: mode }),
          ...(resolution && { resolution }),
          ...(audio !== undefined && { audio }),
        },
      },
    };
  }
  const {
    model,
    imageSize,
    aspectRatio,
    quality,
    width,
    height,
    midjourneyOptions,
    negativePrompt,
    numberOfImages,
    referenceImages,
  } = run.request.input;
  return {
    ...base,
    status,
    inputs: [],
    request: {
      kind: "image",
      input: {
        projectId: run.request.input.projectId,
        model,
        imageSize,
        aspectRatio,
        numberOfImages,
        ...(quality && { quality }),
        ...(width && { width }),
        ...(height && { height }),
        ...(midjourneyOptions && { midjourneyOptions }),
        ...(status === "succeeded" && negativePrompt && { negativePrompt }),
        ...(referenceImages?.length && { referenceCount: referenceImages.length }),
      },
    },
  };
}

export type NodeFlowRunRecord = NodeFlowSubmission | NodeFlowFinishedRun;
export const nodeFlowRunRecordSchema = z.union([
  nodeFlowFinishedRunSchema,
  nodeFlowSubmissionSchema.transform(compactNodeFlowRun),
]);

export const MAX_NODE_FLOW_DOCUMENT_BYTES = 256 * 1024;

export const nodeFlowDocumentSchema = z
  .strictObject({
    format: z.literal(NODE_FLOW_FORMAT),
    version: z.literal(2),
    revision: nodeFlowRevisionSchema,
    nodes: z.array(nodeFlowNodeSchema).max(200),
    edges: z
      .array(
        z.strictObject({
          id: z.string().min(1).max(128),
          source: nodeIdSchema,
          target: nodeIdSchema,
          order: z.number().int().min(0).max(1_000_000).optional(),
        }),
      )
      .max(400),
    groups: z.array(nodeFlowGroupSchema).max(50).optional(),
    stacks: z.array(nodeFlowStackSchema).max(50).optional(),
    viewport: nodeFlowViewportSchema,
    viewportInitialized: z.boolean().optional(),
    runs: z.array(nodeFlowRunRecordSchema).max(MAX_NODE_FLOW_RUNS),
    timeline: nodeFlowTimelineSchema.optional(),
  })
  .superRefine((document, context) => {
    const issue = (path: Array<string | number>, message: string) =>
      context.addIssue({ code: "custom", path, message });
    const nodes = new Map(document.nodes.map((node) => [node.id, node]));
    if (nodes.size !== document.nodes.length) issue(["nodes"], "Node IDs must be unique");
    const edgeIds = new Set<string>();
    const connections = new Set<string>();
    for (const [index, edge] of document.edges.entries()) {
      const source = nodes.get(edge.source);
      const target = nodes.get(edge.target);
      const connection = JSON.stringify([edge.source, edge.target]);
      if (
        !source ||
        !target ||
        edge.source === edge.target ||
        edgeIds.has(edge.id) ||
        connections.has(connection)
      ) {
        issue(["edges", index], "Edges must connect existing distinct nodes without duplicates");
      }
      edgeIds.add(edge.id);
      connections.add(connection);
    }
    const runs = new Map(document.runs.map((run) => [run.id, run]));
    if (runs.size !== document.runs.length) issue(["runs"], "Run IDs must be unique");
    const activeNodes = new Set<string>();
    for (const [index, run] of document.runs.entries()) {
      const owner = nodes.get(run.nodeId);
      const active = ["submitting", "unknown", "queued", "running"].includes(run.status);
      if (active && (!owner || activeNodes.has(run.nodeId)))
        issue(["runs", index], "Active runs need a unique existing owner");
      if (active) activeNodes.add(run.nodeId);
      if (
        (owner && owner.type !== nodeFlowRunMediaType(run)) ||
        run.results.some((result) => result.mediaType !== nodeFlowRunMediaType(run))
      ) {
        issue(["runs", index], "Run and result media types must match their owner");
      }
    }
    if (activeNodes.size > 100) issue(["runs"], "At most 100 tasks can be polled at once");
    for (const [index, node] of document.nodes.entries()) {
      if (node.resultHistory !== undefined) {
        if (node.type !== "image" && node.type !== "video") {
          issue(["nodes", index, "resultHistory"], "Only media nodes can contain result history");
        }
        for (const [batchIndex, batch] of node.resultHistory.entries()) {
          const run = runs.get(batch.runId);
          if (
            !run ||
            nodeFlowRunMediaType(run) !== node.type ||
            batch.mediaIds.some(
              (id) =>
                !run.results.some(
                  (result) => result.mediaId === id && result.mediaType === node.type,
                ),
            )
          )
            issue(
              ["nodes", index, "resultHistory", batchIndex],
              "History must identify saved results of the same media type",
            );
        }
      }
      if (node.resultPreview) {
        const preview = node.resultPreview;
        const run = runs.get(preview.runId);
        const member = node.resultHistory?.find((batch) => batch.runId === preview.runId);
        if (
          (node.type !== "image" && node.type !== "video") ||
          !member?.mediaIds.includes(preview.mediaId) ||
          !run ||
          nodeFlowRunMediaType(run) !== node.type ||
          !run.results.some(
            (result) => result.mediaId === preview.mediaId && result.mediaType === node.type,
          )
        )
          issue(
            ["nodes", index, "resultPreview"],
            "Preview must identify a member of this node's saved result history",
          );
      }
      if (node.text !== undefined && node.type !== "text")
        issue(["nodes", index, "text"], "Only text nodes can contain text");
      if (node.shots && node.type !== "text")
        issue(["nodes", index, "shots"], "Only text nodes can contain a shot table");
      if (node.draft.audio && node.type !== "audio")
        issue(["nodes", index, "draft", "audio"], "Only audio nodes can contain audio settings");
      // Audio nodes own their uploaded/generated audio media (D06); text nodes never own media.
      if (node.type === "text" && (node.media || node.origin))
        issue(["nodes", index], "Text nodes cannot own generated media");
      if (!node.origin) continue;
      const result = runs
        .get(node.origin.runId)
        ?.results.find((item) => item.mediaId === node.origin!.mediaId);
      if (
        !result ||
        result.mediaType !== node.type ||
        node.media?.id !== result.mediaId ||
        node.media.url !== result.url
      ) {
        issue(["nodes", index, "origin"], "Media origin must identify its saved run result");
      }
    }
    const groupedNodes = new Set<string>();
    if (document.groups) {
      const groupIds = new Set<string>();
      for (const [index, group] of document.groups.entries()) {
        const uniqueMembers = new Set(group.nodeIds);
        if (
          groupIds.has(group.id) ||
          uniqueMembers.size !== group.nodeIds.length ||
          group.nodeIds.some((nodeId) => !nodes.has(nodeId))
        )
          issue(["groups", index], "Groups need a unique id and unique existing member nodes");
        for (const nodeId of group.nodeIds) {
          if (groupedNodes.has(nodeId))
            issue(["groups", index], "A node can belong to at most one group");
          groupedNodes.add(nodeId);
        }
        groupIds.add(group.id);
      }
    }
    const stackedNodes = new Set<string>();
    if (document.stacks) {
      const stackIds = new Set<string>();
      for (const [index, stack] of document.stacks.entries()) {
        const uniqueMembers = new Set(stack.nodeIds);
        if (
          stackIds.has(stack.id) ||
          uniqueMembers.size !== stack.nodeIds.length ||
          stack.nodeIds.some((nodeId) => !nodes.has(nodeId))
        )
          issue(["stacks", index], "Stacks need a unique id and unique existing member nodes");
        for (const nodeId of stack.nodeIds) {
          if (stackedNodes.has(nodeId) || groupedNodes.has(nodeId))
            issue(["stacks", index], "A node can belong to at most one group or stack");
          stackedNodes.add(nodeId);
        }
        stackIds.add(stack.id);
      }
      for (const nodeId of stackedNodes) {
        if (groupedNodes.has(nodeId)) issue(["stacks"], "Groups and stacks cannot share a node");
      }
    }
    if (document.timeline) {
      const shotIds = new Set<string>();
      for (const [index, shot] of document.timeline.shots.entries()) {
        const node = nodes.get(shot.nodeId);
        if (node?.type !== "video" || shotIds.has(shot.nodeId)) {
          issue(["timeline", "shots", index], "Timeline shots must be unique existing video nodes");
        }
        if (
          shot.trimStart !== undefined &&
          shot.trimEnd !== undefined &&
          shot.trimEnd <= shot.trimStart
        ) {
          issue(["timeline", "shots", index], "Timeline trim must end after it starts");
        }
        shotIds.add(shot.nodeId);
      }
    }
    if (nodeFlowSerializedSize(document) > MAX_NODE_FLOW_DOCUMENT_BYTES)
      issue([], "Flow document exceeds 256 KiB");
  });
export type NodeFlowDocument = z.infer<typeof nodeFlowDocumentSchema>;
export const nodeFlowStoredDocumentSchema = z.union([
  legacyNodeFlowDocumentSchema,
  nodeFlowDocumentSchema,
]);
export type NodeFlowStoredDocument = z.infer<typeof nodeFlowStoredDocumentSchema>;

/** Recognize the editor marker even when its version or document is unsupported. */
export function isNodeFlowDocument(value: unknown): value is { format: typeof NODE_FLOW_FORMAT } {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "format" in value &&
    value.format === NODE_FLOW_FORMAT
  );
}

export function createNodeFlowDocument(): NodeFlowDocument {
  return {
    format: NODE_FLOW_FORMAT,
    version: 2,
    revision: 0,
    nodes: [],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    runs: [],
  };
}

export function migrateNodeFlowDocument(stored: NodeFlowStoredDocument): NodeFlowDocument {
  if (stored.version === 2) return stored;
  return migrateLegacyDocument(stored);
}

function migrateLegacyDocument(stored: LegacyNodeFlowDocument): NodeFlowDocument {
  const position = (id: LegacyNodeFlowDocument["nodes"][number]["id"]) => ({
    ...stored.nodes.find((node) => node.id === id)!.position,
  });
  const nodes: NodeFlowNode[] = [
    {
      id: "reference",
      type: "image",
      position: position("reference"),
      title: "",
      media: stored.reference && { ...stored.reference },
      draft: { prompt: "", count: 1 },
      origin: null,
    },
    {
      id: "variants",
      type: "image",
      position: position("variants"),
      title: "",
      media: null,
      draft: { prompt: stored.variants.prompt, count: stored.variants.count },
      origin: null,
    },
    {
      id: "video",
      type: "video",
      position: position("video"),
      title: "",
      media: null,
      draft: { prompt: stored.video.prompt, count: 1 },
      origin: null,
    },
  ];
  const runs: NodeFlowSubmission[] = [];
  const resultNodes = new Map<string, string>();
  for (const kind of ["variants", "video"] as const) {
    const run = stored[kind].run;
    if (!run) continue;
    runs.push({ ...run, nodeId: kind, inputs: legacyInputs(run, stored) });
    for (const [index, result] of run.results.entries()) {
      if (resultNodes.has(result.mediaId)) continue;
      const id = index === 0 ? kind : `result-${result.mediaId}`;
      resultNodes.set(result.mediaId, id);
      const media: NodeFlowMedia = {
        id: result.mediaId,
        url: result.url,
        ...(result.width !== undefined && { width: result.width }),
        ...(result.height !== undefined && { height: result.height }),
      };
      if (index === 0) {
        const owner = nodes.find((node) => node.id === kind)!;
        owner.media = media;
        owner.origin = { runId: run.id, mediaId: result.mediaId };
      } else {
        const origin = position(kind);
        nodes.push({
          id,
          type: result.mediaType,
          title: "",
          media,
          draft: { prompt: "", count: 1 },
          origin: { runId: run.id, mediaId: result.mediaId },
          position: { x: origin.x, y: Math.min(1_000_000, origin.y + index * 300) },
        });
      }
    }
  }
  const edges: NodeFlowDocument["edges"] = [];
  if (stored.edges.some((edge) => edge.source === "reference" && edge.target === "variants")) {
    for (const node of nodes.filter(
      (node) =>
        node.id === "variants" ||
        (!!stored.variants.run && node.origin?.runId === stored.variants.run.id),
    )) {
      edges.push({ id: `reference-${node.id}`, source: "reference", target: node.id });
    }
  }
  const selectedResult = stored.variants.run?.results.find(
    (result) => result.mediaId === stored.selection.mediaId,
  );
  const selected = selectedResult && resultNodes.get(selectedResult.mediaId);
  if (
    selected &&
    stored.edges.some((edge) => edge.source === "variants" && edge.target === "selection") &&
    stored.edges.some((edge) => edge.source === "selection" && edge.target === "video")
  ) {
    for (const node of nodes.filter(
      (node) =>
        node.id === "video" || (!!stored.video.run && node.origin?.runId === stored.video.run.id),
    )) {
      edges.push({ id: `${selected}-${node.id}`, source: selected, target: node.id });
    }
  }
  for (const run of runs) {
    run.inputs = run.inputs.map((input) => ({
      ...input,
      nodeId: resultNodes.get(input.media.id) ?? input.nodeId,
    }));
  }
  return {
    format: NODE_FLOW_FORMAT,
    version: 2,
    revision: stored.revision,
    nodes,
    edges,
    viewport: { ...stored.viewport },
    runs,
  };
}

function legacyInputs(
  run: NodeFlowRun,
  document: LegacyNodeFlowDocument,
): NodeFlowRunRecord["inputs"] {
  const input = run.request.input;
  const urls = [...(input.referenceImages ?? [])];
  if (run.request.kind === "video") {
    if (run.request.input.startImage) urls.push(run.request.input.startImage);
    if (run.request.input.endImage) urls.push(run.request.input.endImage);
  }
  return [...new Set(urls)].map((url, index) => {
    const result = document.variants.run?.results.find((item) => item.url === url);
    if (result)
      return {
        nodeId: "variants",
        media: {
          id: result.mediaId,
          url,
          ...(result.width !== undefined && { width: result.width }),
          ...(result.height !== undefined && { height: result.height }),
        },
      };
    if (document.reference?.url === url)
      return { nodeId: "reference", media: { ...document.reference } };
    return {
      nodeId: `legacy-input-${run.id}-${index}`,
      media: { id: `legacy-input-${index}`, url },
    };
  });
}
