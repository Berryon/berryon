import {
  type AgentToolDefinition,
  flowAgentNodeTypeSchema,
  flowAgentOperationsSchema,
} from "@repo/shared";
import { z } from "zod";
import type { FlowGraphSession } from "./flow-graph-session";
import { defineAgentTool } from "./tool-definitions";
import type { AgentToolHandler } from "./tool-execution";
import { emitCanvasAction } from "./tool-handler-events";

const MODEL_FLOW_EDIT_INVALID = "MODEL_FLOW_EDIT_INVALID";

const modelOperationSchema = z.object({
  type: z.enum(["add_node", "update_node", "remove_node", "connect", "disconnect"]),
  refId: z
    .string()
    .nullish()
    .describe("add_node: a short new name that later operations in this call can use."),
  nodeType: flowAgentNodeTypeSchema.nullish().describe("add_node: required."),
  nodeId: z
    .string()
    .nullish()
    .describe(
      "update_node, remove_node: the target. Only nodes you added this turn can be removed.",
    ),
  source: z.string().nullish().describe("connect, disconnect: node the content comes from."),
  target: z.string().nullish().describe("connect, disconnect: node that receives it."),
  title: z.string().nullish().describe("add_node, update_node: up to 120 characters."),
  text: z.string().nullish().describe("add_node, update_node: content of a text node."),
  prompt: z
    .string()
    .nullish()
    .describe("add_node, update_node: generation prompt of an image or video node."),
  column: z.number().int().nullish().describe("add_node: left-to-right stage, 0 to 8."),
  row: z.number().int().nullish().describe("add_node: top-to-bottom order, 0 to 12."),
});

function parseOperations(input: unknown) {
  const operations = z.array(modelOperationSchema).parse(input);
  return flowAgentOperationsSchema.safeParse(
    operations.map((operation) =>
      Object.fromEntries(Object.entries(operation).filter(([, value]) => value != null)),
    ),
  );
}

export const flowToolDefinitions: AgentToolDefinition[] = [
  defineAgentTool({
    name: "read_flow",
    description:
      "Read the full title, text and prompt of canvas nodes. The canvas index already lists every node and connection with long text shortened, so use this only when you need the complete wording before editing.",
    inputSchema: z.object({
      nodeIds: z.array(z.string().min(1).max(64)).min(1).max(12).describe("Node ids such as n3."),
    }),
    execution: "server",
    mutatesCanvas: false,
    costsCredits: false,
    parallelSafe: true,
    renderHint: { labelKey: "canvas.agent.tools.readFlow", icon: "eye", resultCard: "none" },
  }),
  defineAgentTool({
    name: "edit_flow",
    description:
      "Change the node canvas: add, update, connect or disconnect nodes. Operations run in order and apply all together or not at all. Refer to existing nodes by id (n3) and to nodes added in this call by their refId. The result returns the updated canvas. Editing never starts a generation.",
    inputSchema: z.object({ operations: z.array(modelOperationSchema).min(1).max(60) }),
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    parallelSafe: false,
    renderHint: { labelKey: "canvas.agent.tools.editFlow", icon: "pencil", resultCard: "canvas" },
  }),
];

export const handleReadFlow: AgentToolHandler = async (tool, _stream, ctx) => {
  const result = ctx.flowGraph?.read(z.array(z.string()).parse(tool.input.nodeIds));
  const text = result?.found
    ? result.text
    : "[read_flow] Error: No such node. Use the ids in the canvas index.";
  ctx.toolResultTexts.push({ toolCallId: tool.toolUseId, text });
  return result?.found
    ? { status: "success" }
    : { status: "error", error: "Node not found", errorCode: "MODEL_FLOW_NODE_NOT_FOUND" };
};

export const handleEditFlow: AgentToolHandler = async (tool, stream, ctx) => {
  const parsed = parseOperations(tool.input.operations);
  let edit: ReturnType<FlowGraphSession["resolve"]>;
  if (!ctx.flowGraph) edit = { error: "This project has no node canvas." };
  else if (parsed.success) edit = ctx.flowGraph.resolve(parsed.data);
  else
    edit = {
      error: parsed.error.issues
        .slice(0, 5)
        .map(({ path, message }) => `operations.${path.join(".")}: ${message}.`)
        .join(" "),
    };
  if ("error" in edit) {
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[edit_flow] Error: Nothing was applied. ${edit.error}`,
    });
    return { status: "error", error: edit.error, errorCode: MODEL_FLOW_EDIT_INVALID };
  }
  await emitCanvasAction(stream, { _type: "edit_flow", ...edit }, ctx, tool);
  return { status: "dispatched" };
};
