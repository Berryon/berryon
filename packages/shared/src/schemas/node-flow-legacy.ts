import { z } from "zod";
import {
  MAX_NODE_FLOW_PROMPT_LENGTH,
  NODE_FLOW_FORMAT,
  nodeFlowMediaSchema,
  nodeFlowPositionSchema,
  nodeFlowRevisionSchema,
  nodeFlowRunSchema,
  nodeFlowSerializedSize,
  nodeFlowViewportSchema,
} from "./node-flow-base";

const nodeIdSchema = z.enum(["reference", "variants", "selection", "video"]);
const positionSchema = nodeFlowPositionSchema;
const allowedEdges = new Set(["reference:variants", "variants:selection", "selection:video"]);

export const legacyNodeFlowDocumentSchema = z
  .strictObject({
    format: z.literal(NODE_FLOW_FORMAT),
    version: z.literal(1),
    revision: nodeFlowRevisionSchema,
    nodes: z
      .array(z.strictObject({ id: nodeIdSchema, position: positionSchema }))
      .length(4)
      .refine((nodes) => new Set(nodes.map((node) => node.id)).size === 4, {
        message: "Each flow node must appear exactly once",
      }),
    edges: z
      .array(
        z.strictObject({
          id: z.string().min(1).max(128),
          source: nodeIdSchema,
          target: nodeIdSchema,
        }),
      )
      .max(3)
      .refine(
        (edges) =>
          new Set(edges.map((edge) => edge.id)).size === edges.length &&
          new Set(edges.map((edge) => `${edge.source}:${edge.target}`)).size === edges.length &&
          edges.every((edge) => allowedEdges.has(`${edge.source}:${edge.target}`)),
        { message: "Only unique forward connections between adjacent flow nodes are supported" },
      ),
    viewport: nodeFlowViewportSchema,
    reference: nodeFlowMediaSchema.nullable(),
    variants: z.strictObject({
      prompt: z.string().max(MAX_NODE_FLOW_PROMPT_LENGTH),
      count: z.union([z.literal(2), z.literal(3), z.literal(4)]),
      run: nodeFlowRunSchema.nullable(),
    }),
    selection: z.strictObject({ mediaId: z.string().min(1).max(256).nullable() }),
    video: z.strictObject({
      prompt: z.string().max(MAX_NODE_FLOW_PROMPT_LENGTH),
      run: nodeFlowRunSchema.nullable(),
    }),
  })
  .superRefine((document, context) => {
    for (const [node, kind] of [
      ["variants", "image"],
      ["video", "video"],
    ] as const) {
      const run = document[node].run;
      if (
        run &&
        (run.request.kind !== kind || run.results.some((result) => result.mediaType !== kind))
      ) {
        context.addIssue({
          code: "custom",
          path: [node, "run"],
          message: `Expected ${kind} run and results`,
        });
      }
    }
    if (nodeFlowSerializedSize(document) > 262_144) {
      context.addIssue({ code: "custom", message: "Flow document exceeds 256 KiB" });
    }
  });
export type LegacyNodeFlowDocument = z.infer<typeof legacyNodeFlowDocumentSchema>;

export function createLegacyNodeFlowDocument(): LegacyNodeFlowDocument {
  return {
    format: NODE_FLOW_FORMAT,
    version: 1,
    revision: 0,
    nodes: [
      { id: "reference", position: { x: 0, y: 100 } },
      { id: "variants", position: { x: 370, y: 100 } },
      { id: "selection", position: { x: 790, y: 100 } },
      { id: "video", position: { x: 1180, y: 100 } },
    ],
    edges: [
      { id: "reference-variants", source: "reference", target: "variants" },
      { id: "variants-selection", source: "variants", target: "selection" },
      { id: "selection-video", source: "selection", target: "video" },
    ],
    viewport: { x: 0, y: 0, zoom: 1 },
    reference: null,
    variants: { prompt: "", count: 3, run: null },
    selection: { mediaId: null },
    video: { prompt: "", run: null },
  };
}
