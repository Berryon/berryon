import { z } from "zod";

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

export const flowAgentGraphSchema = z.object({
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

export const flowAgentRunReceiptSchema = z.object({
  state: z.enum(["awaiting_approval", "started"]),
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
