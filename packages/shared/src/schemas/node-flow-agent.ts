import { z } from "zod";
import { BERRYON_ACCOUNT_LIMITS } from "../config/plans";
import { nodeFlowMusicSchema, nodeFlowVoiceSchema } from "./node-flow-audio";
import {
  MAX_NODE_FLOW_FILM_COMMENTS,
  nodeFlowFilmCommentSchema,
  nodeFlowFilmLiveSchema,
} from "./node-flow-live";

const MAX_FLOW_AGENT_TEXT = 12_000;
const nodeRefSchema = z.string().trim().min(1).max(128);
const titleSchema = z.string().trim().max(120);

export const flowAgentNodeSettingsSchema = z.object({
  model: z.string().min(1).max(128).optional(),
  aspectRatio: z.string().min(1).max(16).optional(),
  resolution: z.string().min(1).max(16).optional(),
  duration: z.number().int().min(1).max(60).optional(),
  count: z.number().int().min(1).max(4).optional(),
  audio: z.boolean().optional(),
});
export type FlowAgentNodeSettings = z.infer<typeof flowAgentNodeSettingsSchema>;

export const flowAgentNodeTypeSchema = z.enum(["text", "image", "video", "audio"]);

export const flowAgentNodeSnapshotSchema = z.object({
  id: nodeRefSchema,
  type: z.enum(["image", "video", "text", "audio", "playlist"]),
  title: z.string().max(255).optional(),
  text: z.string().max(MAX_FLOW_AGENT_TEXT).optional(),
  prompt: z
    .string()
    .max(MAX_FLOW_AGENT_TEXT + 10_000)
    .optional(),
  settings: flowAgentNodeSettingsSchema.optional(),
  mediaUrl: z.string().min(1).max(2_048).optional(),
  running: z.boolean().optional(),
  awaitingApproval: z.boolean().optional(),
  revision: z.string().min(1).max(32),
});
export type FlowAgentNodeSnapshot = z.infer<typeof flowAgentNodeSnapshotSchema>;

const revisionSchema = z.string().min(1).max(32);
const secondsSchema = z.number().finite().min(0);
export const MAX_FILM_SHOTS = 100;
export const MAX_FILM_LINES = 30;
const filmLineSchema = z.string().trim().max(300);
const filmCommentsSchema = z.array(nodeFlowFilmCommentSchema).max(MAX_NODE_FLOW_FILM_COMMENTS);

export const flowAgentFilmSchema = z.object({
  revision: revisionSchema,
  shots: z
    .array(
      z.object({
        nodeId: nodeRefSchema,
        trimStart: secondsSchema,
        trimEnd: secondsSchema,
        sourceSeconds: secondsSchema,
        narration: z.string().max(300).optional(),
        voiceSeconds: secondsSchema.optional(),
        voicePending: z.boolean().optional(),
        comments: filmCommentsSchema.optional(),
      }),
    )
    .max(MAX_FILM_SHOTS),
  transition: z.enum(["cut", "fade"]),
  captions: z.boolean(),
  music: z.string().max(1_000).optional(),
  musicVolume: z.number().min(0).max(1),
  shotAudioVolume: z.number().min(0).max(1),
  duckMusic: z.boolean(),
  voice: nodeFlowVoiceSchema.optional(),
  live: nodeFlowFilmLiveSchema.optional(),
  selectedNodeId: nodeRefSchema.optional(),
});
export type FlowAgentFilm = z.infer<typeof flowAgentFilmSchema>;

export const flowAgentGraphSchema = z.object({
  film: flowAgentFilmSchema.optional(),
  nodes: z.array(flowAgentNodeSnapshotSchema).max(200),
  edges: z.array(z.object({ source: nodeRefSchema, target: nodeRefSchema })).max(400),
  selectedNodeIds: z.array(nodeRefSchema).max(200),
});
export type FlowAgentGraph = z.infer<typeof flowAgentGraphSchema>;

export const flowAgentOperationSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("add_node"),
    refId: z.string().trim().min(1).max(64),
    nodeType: flowAgentNodeTypeSchema,
    title: titleSchema.optional(),
    text: z.string().max(MAX_FLOW_AGENT_TEXT).optional(),
    prompt: z.string().max(4_000).optional(),
    settings: flowAgentNodeSettingsSchema.optional(),
    column: z.number().int().min(0).max(8).optional(),
    row: z.number().int().min(0).max(12).optional(),
  }),
  z.object({
    type: z.literal("update_node"),
    nodeId: nodeRefSchema,
    title: titleSchema.optional(),
    text: z.string().max(MAX_FLOW_AGENT_TEXT).optional(),
    prompt: z.string().max(MAX_FLOW_AGENT_TEXT).optional(),
    settings: flowAgentNodeSettingsSchema.optional(),
  }),
  z.object({
    type: z.literal("remove_node"),
    nodeId: nodeRefSchema,
  }),
  z.object({ type: z.literal("connect"), source: nodeRefSchema, target: nodeRefSchema }),
  z.object({ type: z.literal("disconnect"), source: nodeRefSchema, target: nodeRefSchema }),
]);
export type FlowAgentOperation = z.infer<typeof flowAgentOperationSchema>;

export const flowAgentOperationsSchema = z.array(flowAgentOperationSchema).min(1).max(60);

export const editFlowActionSchema = z.object({
  _type: z.literal("edit_flow"),
  runId: z.guid(),
  projectId: z.guid(),
  toolCallId: z.string().min(1),
  operations: flowAgentOperationsSchema,
  expectedRevisions: z.record(nodeRefSchema, z.string().min(1).max(32)),
});
export type EditFlowAction = z.infer<typeof editFlowActionSchema>;

export const requestFlowRunActionSchema = z.object({
  _type: z.literal("request_flow_run"),
  runId: z.guid(),
  projectId: z.guid(),
  toolCallId: z.string().min(1),
  nodeIds: z.array(nodeRefSchema).min(1).max(50),
  regenerate: z.boolean(),
  automaticRedo: z.boolean().optional(),
  followUp: z.string().trim().min(1).max(500).optional(),
  expectedRevisions: z.record(nodeRefSchema, z.string().min(1).max(32)),
});
export type RequestFlowRunAction = z.infer<typeof requestFlowRunActionSchema>;

export const MAX_FLOW_MEDIA_EDITS = BERRYON_ACCOUNT_LIMITS.maxActiveGenerationTasks;
export const flowMediaOperations = [
  "remove-background",
  "upscale",
  "expand",
  "angle",
  "relight",
  "storyboard",
  "turnaround",
  "extend",
  "edit",
] as const;

export const flowMediaEditSchema = z.object({
  nodeId: nodeRefSchema,
  operation: z.enum(flowMediaOperations),
  prompt: z
    .string()
    .trim()
    .max(4000)
    .nullish()
    .describe(
      "Required instruction for video edit. Optional continuation, expansion or lighting description.",
    ),
  factor: z
    .number()
    .nullish()
    .describe("Upscale: image 2 or 4, video 2, 3 or 4. Expand: 1, 1.25, 1.5 or 2."),
  aspectRatio: z
    .string()
    .nullish()
    .describe("Expand: original, 1:1, 3:4, 2:3, 9:16, 4:3, 3:2, 16:9, 4:5 or 5:4."),
  seconds: z
    .number()
    .nullish()
    .describe("Extend by 2, 3, 5, 8, 10, 15, 20, 30 or 45 seconds. Default 5."),
  horizontal: z
    .number()
    .min(-180)
    .max(180)
    .nullish()
    .describe("Angle: degrees from -180 to 180, left -90, right 90, back 180."),
  vertical: z
    .number()
    .min(-30)
    .max(90)
    .nullish()
    .describe("Angle: degrees from -30 to 90, high 60, low -30."),
});
export type FlowMediaEdit = z.infer<typeof flowMediaEditSchema>;

export const requestFlowMediaActionSchema = requestFlowRunActionSchema
  .omit({ nodeIds: true, regenerate: true, automaticRedo: true })
  .extend({
    _type: z.literal("request_flow_media"),
    edits: z.array(flowMediaEditSchema).min(1).max(MAX_FLOW_MEDIA_EDITS),
  });
export type RequestFlowMediaAction = z.infer<typeof requestFlowMediaActionSchema>;

const filmActionSchema = z.object({
  runId: z.guid(),
  projectId: z.guid(),
  toolCallId: z.string().min(1),
  expectedRevision: revisionSchema,
});

export const flowFilmEditSchema = z.object({
  shots: z
    .array(
      z.object({
        nodeId: nodeRefSchema,
        trimStart: secondsSchema.optional(),
        trimEnd: secondsSchema.optional(),
        narration: filmLineSchema.optional(),
        comments: filmCommentsSchema.optional(),
      }),
    )
    .min(1)
    .max(MAX_FILM_SHOTS)
    .optional(),
  transition: z.enum(["cut", "fade"]).optional(),
  captions: z.boolean().optional(),
  live: nodeFlowFilmLiveSchema.partial().optional(),
  musicVolume: z.number().min(0).max(1).optional(),
  shotAudioVolume: z.number().min(0).max(1).optional(),
  duckMusic: z.boolean().optional(),
  removeMusic: z.boolean().optional(),
  removeVoice: z.array(nodeRefSchema).max(MAX_FILM_SHOTS).optional(),
});
export type FlowFilmEdit = z.infer<typeof flowFilmEditSchema>;

export const editFilmActionSchema = filmActionSchema.extend({
  _type: z.literal("edit_film"),
  edit: flowFilmEditSchema,
});
export type EditFilmAction = z.infer<typeof editFilmActionSchema>;

export const requestFilmAudioActionSchema = filmActionSchema.extend({
  _type: z.literal("request_film_audio"),
  voice: nodeFlowVoiceSchema.optional(),
  lines: z
    .array(z.object({ nodeId: nodeRefSchema, text: filmLineSchema.min(1) }))
    .max(MAX_FILM_LINES),
  music: nodeFlowMusicSchema
    .extend({ description: z.string().trim().min(1).max(1_000) })
    .optional(),
  followUp: z.string().trim().min(1).max(500).optional(),
});
export type RequestFilmAudioAction = z.infer<typeof requestFilmAudioActionSchema>;

export const flowAgentRunReceiptSchema = z.object({
  state: z.enum(["awaiting_approval", "started"]),
  automatic: z.boolean().optional(),
  nodeIds: z.array(nodeRefSchema).min(1).max(50),
  totalMicroUsd: z.number().int().nonnegative().nullable(),
});
export type FlowAgentRunReceipt = z.infer<typeof flowAgentRunReceiptSchema>;

export const FLOW_AGENT_RUN_RESULTS = ["succeeded", "failed", "not_started"] as const;

export const flowAgentRunReportSchema = z.object({
  type: z.literal("flow_run"),
  automaticRedo: z.boolean().optional(),
  followUp: z.string().trim().min(1).max(500).optional(),
  nodes: z
    .array(
      z.object({
        nodeId: nodeRefSchema,
        title: z.string().max(255),
        result: z.enum(FLOW_AGENT_RUN_RESULTS),
        operation: z.enum(flowMediaOperations).optional(),
        error: z.string().max(500).optional(),
      }),
    )
    .min(1)
    .max(50),
});
export type FlowAgentRunReport = z.infer<typeof flowAgentRunReportSchema>;

export const flowAgentEditResultSchema = z.object({
  graph: flowAgentGraphSchema,
  created: z.record(z.string().min(1).max(64), nodeRefSchema),
  run: flowAgentRunReceiptSchema.optional(),
});
export type FlowAgentEditResult = z.infer<typeof flowAgentEditResultSchema>;

export const flowAgentChatRequestSchema = z
  .object({
    projectId: z.guid(),
    clientSubmissionId: z.guid(),
    message: z.string().trim().min(1).max(10_000).optional(),
    runReport: flowAgentRunReportSchema.optional(),
    continueRunId: z.uuid().optional(),
    graph: flowAgentGraphSchema,
    uiLocale: z.string().trim().min(2).max(35).optional(),
  })
  .refine(
    (request) =>
      [request.message, request.runReport, request.continueRunId].filter(Boolean).length === 1,
    {
      message: "Send either a message or a run report",
    },
  );
export type FlowAgentChatRequest = z.infer<typeof flowAgentChatRequestSchema>;
