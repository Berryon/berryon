import { z } from "zod";
import { nodeFlowNodeSchema, nodeFlowRunRecordSchema } from "./node-flow";

/** Edge shape copied from the flow document so templates can round-trip connections. */
export const flowTemplateEdgeSchema = z.strictObject({
  id: z.string().min(1).max(128),
  source: z.string().min(1).max(128),
  target: z.string().min(1).max(128),
  order: z.number().int().min(0).max(1_000_000).optional(),
});
export type FlowTemplateEdge = z.infer<typeof flowTemplateEdgeSchema>;

export const MAX_FLOW_TEMPLATE_NODES = 50;
export const MAX_FLOW_TEMPLATE_EDGES = 100;
export const MAX_FLOW_TEMPLATE_RUNS = 100;
export const MAX_FLOW_TEMPLATE_PAYLOAD_BYTES = 200_000;

/** Self-contained slice of a flow document: nodes, internal edges and their runs. */
export const flowTemplatePayloadSchema = z.strictObject({
  nodes: z.array(nodeFlowNodeSchema).min(1).max(MAX_FLOW_TEMPLATE_NODES),
  edges: z.array(flowTemplateEdgeSchema).max(MAX_FLOW_TEMPLATE_EDGES),
  runs: z.array(nodeFlowRunRecordSchema).max(MAX_FLOW_TEMPLATE_RUNS),
});
export type FlowTemplatePayload = z.infer<typeof flowTemplatePayloadSchema>;

export const flowTemplateNameSchema = z.string().trim().min(1).max(80);
export const listFlowTemplatesSchema = z.strictObject({});
export const getFlowTemplateSchema = z.strictObject({ id: z.uuid() });
export const createFlowTemplateSchema = z.strictObject({
  name: flowTemplateNameSchema,
  description: z.string().trim().max(500).optional(),
  payload: flowTemplatePayloadSchema,
});
export type CreateFlowTemplateInput = z.infer<typeof createFlowTemplateSchema>;
export const updateFlowTemplateSchema = z.strictObject({
  id: z.uuid(),
  name: flowTemplateNameSchema.optional(),
  description: z.string().trim().max(500).optional(),
});
export const deleteFlowTemplateSchema = z.strictObject({ id: z.uuid() });

export const flowTemplateSummarySchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  nodeCount: z.number().int(),
  edgeCount: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type FlowTemplateSummary = z.infer<typeof flowTemplateSummarySchema>;
export const flowTemplateDetailSchema = flowTemplateSummarySchema.extend({
  payload: flowTemplatePayloadSchema,
});
export type FlowTemplateDetail = z.infer<typeof flowTemplateDetailSchema>;
