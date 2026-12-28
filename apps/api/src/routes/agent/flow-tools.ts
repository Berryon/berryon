import {
  type AgentToolDefinition,
  type FlowAgentEditResult,
  type FlowAgentRunReceipt,
  type FlowMediaEdit,
  flowAgentNodeTypeSchema,
  flowAgentOperationsSchema,
  flowMediaEditSchema,
  flowMediaOperations,
  formatBalanceUsd,
  MAX_FLOW_MEDIA_EDITS,
} from "@repo/shared";
import { z } from "zod";
import type { FlowGraphSession } from "./flow-graph-session";
import { describeFlowModels } from "./flow-models";
import { type CopyLanguageHint, chineseCopyFor } from "./response-language";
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
  model: z
    .string()
    .nullish()
    .describe("add_node, update_node: exact model id from list_models, only if the user cares."),
  aspectRatio: z.string().nullish().describe('add_node, update_node: such as "9:16".'),
  resolution: z
    .string()
    .nullish()
    .describe('add_node, update_node: such as "2K" for images or "1080p" for video.'),
  duration: z.number().int().nullish().describe("add_node, update_node: video seconds."),
  count: z.number().int().nullish().describe("add_node, update_node: images per run, 1 to 4."),
  audio: z.boolean().nullish().describe("add_node, update_node: generated sound in a video."),
  column: z.number().int().nullish().describe("add_node: left-to-right stage, 0 to 8."),
  row: z.number().int().nullish().describe("add_node: top-to-bottom order, 0 to 12."),
});

function withoutNulls(value: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item != null));
}

function parseOperations(input: unknown) {
  const operations = z.array(modelOperationSchema).parse(input);
  return flowAgentOperationsSchema.safeParse(
    operations.map(({ model, aspectRatio, resolution, duration, count, audio, ...operation }) => {
      const settings = withoutNulls({ model, aspectRatio, resolution, duration, count, audio });
      return {
        ...withoutNulls(operation),
        ...(Object.keys(settings).length > 0 && { settings }),
      };
    }),
  );
}

const supportedMedia =
  "Images: remove-background, upscale, expand, angle (camera horizontal -180 to 180, vertical -30 to 90), relight, storyboard (nine shots), turnaround (three views). Videos: extend, edit, upscale. Repaint and erase require a mask painted by the user.";
const mediaInput = z.object({
  edits: z
    .array(
      flowMediaEditSchema.extend({
        operation: z.string().describe(flowMediaOperations.join(", ")),
      }),
    )
    .min(1)
    .max(MAX_FLOW_MEDIA_EDITS),
  followUp: z
    .string()
    .max(500)
    .nullish()
    .describe("Only a further step the user explicitly asked for after these edits succeed."),
});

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
    name: "inspect_media",
    description:
      "Look at the pictures on image nodes and at frames of video nodes. Use it when the answer depends on what a node looks like, to compare nodes, or to check generated results. The pictures arrive right after this call. It shows no sound and only sampled frames of a video.",
    inputSchema: z.object({
      nodeIds: z
        .array(z.string().min(1).max(64))
        .min(1)
        .max(6)
        .describe("Image and video node ids such as n3 that have media."),
    }),
    execution: "server",
    mutatesCanvas: false,
    costsCredits: false,
    parallelSafe: true,
    renderHint: { labelKey: "canvas.agent.tools.inspectMedia", icon: "eye", resultCard: "none" },
  }),
  defineAgentTool({
    name: "list_models",
    description:
      "List the image or video models this canvas offers, with ids, aspect ratios, resolutions, durations, reference limits and the lowest price. Use it before setting a model, or when the user asks what is available or cheaper.",
    inputSchema: z.object({ type: z.enum(["image", "video"]) }),
    execution: "server",
    mutatesCanvas: false,
    costsCredits: false,
    parallelSafe: true,
    renderHint: { labelKey: "canvas.agent.tools.listModels", icon: "search", resultCard: "none" },
  }),
  defineAgentTool({
    name: "edit_flow",
    description:
      "Change the node canvas: add, update, connect or disconnect nodes, and set their model, aspect ratio, resolution, duration, image count or sound. Operations run in order and apply all together or not at all. Refer to existing nodes by id (n3) and to nodes added in this call by their refId. The result returns the updated canvas. Editing never starts a generation.",
    inputSchema: z.object({ operations: z.array(modelOperationSchema).min(1).max(60) }),
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    parallelSafe: false,
    renderHint: { labelKey: "canvas.agent.tools.editFlow", icon: "pencil", resultCard: "canvas" },
  }),
  defineAgentTool({
    name: "run_nodes",
    description:
      "Ask to generate image and video nodes. Only for an explicit request to generate, never as a follow-up to building or editing. The canvas prices the request and shows the user an approval card; nothing is generated or charged until they approve, unless they set an automatic budget that covers it. Dependencies between the listed nodes run in order, so list a reference, its keyframes and their videos together when the user wants all of them. Nodes that already have a result are skipped unless regenerate is true.",
    inputSchema: z.object({
      nodeIds: z.array(z.string().min(1).max(64)).min(1).max(50).describe("Node ids such as n3."),
      regenerate: z
        .boolean()
        .nullish()
        .describe("true only when the user wants new results for nodes that already have one."),
      followUp: z
        .string()
        .max(500)
        .nullish()
        .describe(
          "The next step the user already asked for beyond these nodes. You are called again with the results. Leave it out when these nodes are everything the user asked to generate; never plan further stages, checks or videos on your own.",
        ),
      note: z
        .string()
        .max(300)
        .nullish()
        .describe(
          "One or two sentences shown to the user with the request, in their language: what you changed first, or why nodes failed and what you fixed. Omit for a plain request. Do not mention the card or approval, and never say anything was requested, started or generated.",
        ),
    }),
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    parallelSafe: false,
    renderHint: { labelKey: "canvas.agent.tools.runNodes", icon: "play", resultCard: "none" },
  }),
  defineAgentTool({
    name: "edit_media",
    description: `Propose edits to existing media, one new connected result per edit. Put all independent edits in one call for one price and approval. Use node ids such as n3. ${supportedMedia}`,
    inputSchema: mediaInput,
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    parallelSafe: false,
    renderHint: { labelKey: "canvas.agent.tools.editFlow", icon: "pencil", resultCard: "none" },
  }),
];

export const handleEditMedia: AgentToolHandler = async (tool, stream, ctx) => {
  const fail = (reason: string) => {
    const error = `${reason} ${supportedMedia}`;
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[edit_media] Error: Nothing was requested. ${error}`,
    });
    return { status: "error" as const, error, errorCode: MODEL_FLOW_EDIT_INVALID };
  };
  if (!ctx.flowGraph) return fail("No canvas.");
  const input = mediaInput.safeParse(tool.input);
  if (!input.success)
    return fail(`Send 1 to ${MAX_FLOW_MEDIA_EDITS} edits with nodeId and operation.`);
  const edits: FlowMediaEdit[] = [];
  const revisions = new Map<string, string>();
  for (const raw of input.data.edits) {
    const parsed = flowMediaEditSchema.safeParse(withoutNulls(raw));
    if (!parsed.success) return fail("Unsupported operation.");
    const edit = parsed.data;
    const [{ node }] = ctx.flowGraph.findMedia([edit.nodeId]);
    if (!node) return fail(`Unknown node ${edit.nodeId}.`);
    const video = node.type === "video";
    if (
      (!video && node.type !== "image") ||
      (edit.operation !== "upscale" && video !== ["edit", "extend"].includes(edit.operation))
    )
      return fail(`${edit.nodeId} is a ${node.type} node.`);
    if (!node.mediaUrl) return fail(`${edit.nodeId} has no media yet.`);
    if (node.running) return fail(`${edit.nodeId} is running.`);
    const resolved = { ...edit, nodeId: node.id };
    if (edits.some((item) => JSON.stringify(item) === JSON.stringify(resolved)))
      return fail("Duplicate edit.");
    edits.push(resolved);
    revisions.set(node.id, node.revision);
  }
  const followUp = input.data.followUp?.trim();
  await emitCanvasAction(
    stream,
    {
      _type: "request_flow_media",
      edits,
      expectedRevisions: Object.fromEntries(revisions),
      ...(followUp && { followUp }),
    },
    ctx,
    tool,
  );
  return { status: "dispatched" };
};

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

const MEDIA_RESULTS = {
  shown: "shown below",
  already_shown: "already shown earlier in this turn",
  limit_reached: "not shown, this turn has reached its picture limit",
  unavailable: "could not be opened",
};

export const handleInspectMedia: AgentToolHandler = async (tool, _stream, ctx) => {
  const targets = ctx.flowGraph?.findMedia(z.array(z.string()).parse(tool.input.nodeIds)) ?? [];
  const lines = await Promise.all(
    targets.map(async ({ alias, node }) => {
      if (!node) return { alias, text: "no such node" };
      if (node.type !== "image" && node.type !== "video")
        return { alias, text: `is not visual (${node.type}), only images and videos can be seen` };
      if (!node.mediaUrl) return { alias, text: "has no media yet" };
      const result = (await ctx.flowMedia?.show(node, alias, ctx.abortSignal)) ?? "unavailable";
      return {
        alias,
        text: MEDIA_RESULTS[result],
        seen: result === "shown" || result === "already_shown",
      };
    }),
  );
  const seen = lines.some((line) => line.seen);
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `[inspect_media]${seen ? "" : " Error: Nothing could be shown."} ${lines.map(({ alias, text }) => `${alias}: ${text}.`).join(" ")}`,
  });
  return seen
    ? { status: "success" }
    : { status: "error", error: "No media to show", errorCode: "MODEL_FLOW_MEDIA_UNAVAILABLE" };
};

export const handleListModels: AgentToolHandler = async (tool, _stream, ctx) => {
  const type = tool.input.type === "video" ? "video" : "image";
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: JSON.stringify(describeFlowModels(type)),
  });
  return { status: "success" };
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

export const handleRunNodes: AgentToolHandler = async (tool, stream, ctx) => {
  const regenerate = tool.input.regenerate === true;
  const run = ctx.flowGraph?.resolveRun(
    z.array(z.string()).parse(tool.input.nodeIds),
    regenerate,
  ) ?? { error: "This project has no node canvas." };
  if ("error" in run) {
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[run_nodes] Error: Nothing was requested. ${run.error}`,
    });
    return { status: "error", error: run.error, errorCode: "MODEL_FLOW_RUN_INVALID" };
  }
  const followUp = typeof tool.input.followUp === "string" ? tool.input.followUp.trim() : "";
  await emitCanvasAction(
    stream,
    {
      _type: "request_flow_run",
      ...run,
      regenerate,
      ...(followUp && { followUp }),
    },
    ctx,
    tool,
  );
  return { status: "dispatched" };
};

export function flowRunNotice(
  graph: FlowGraphSession,
  run: FlowAgentRunReceipt,
  language: CopyLanguageHint,
  media = false,
): string {
  const chinese = chineseCopyFor(language);
  const titles = graph.titles(run.nodeIds);
  const shown = titles.slice(0, 6).join(chinese ? "、" : ", ");
  const count = run.nodeIds.length;
  const price = run.totalMicroUsd === null ? "" : formatBalanceUsd(run.totalMicroUsd);
  if (chinese) {
    const nodes = titles.length > 6 ? `${shown} 等 ${count} 个节点` : shown || `${count} 个节点`;
    const cost = price && `，预计 ${price}`;
    if (media)
      return run.state === "started"
        ? `已在自动预算内开始编辑${nodes}${cost}。结果会保存在新节点中。`
        : `请在卡片上确认编辑${nodes}${cost}。确认后才会开始，原素材会保留。`;
    return run.state === "started"
      ? `已在自动预算内开始生成：${nodes}${cost}。`
      : `请在卡片上确认生成：${nodes}${cost}。确认后才会开始。`;
  }
  const nodes = titles.length > 6 ? `${shown} and ${count - 6} more` : shown || `${count} nodes`;
  const cost = price && `, estimated ${price}`;
  if (media)
    return run.state === "started"
      ? `Started editing ${nodes} within your automatic budget${cost}. Results will appear in new nodes.`
      : `Approve the edits to ${nodes} on the card${cost}. Your originals will stay in place.`;
  return run.state === "started"
    ? `Generation started within your automatic budget: ${nodes}${cost}.`
    : `Approve the generation on the card: ${nodes}${cost}. Nothing starts until you do.`;
}

export function describeFlowAcknowledgement(
  toolName: string,
  graph: FlowGraphSession,
  result: FlowAgentEditResult,
  error?: string,
): string {
  graph.update(result);
  const canvas = `Current canvas: ${graph.describe()}`;
  if (error) return `[${toolName}] Error: ${error}\n${canvas}`;
  if (toolName === "edit_media" && result.run)
    return `[edit_media] ${result.run.state === "started" ? "Started within the automatic budget" : "Waiting for approval"}. No finished result yet.`;
  return `[${toolName}] Applied. New node ids: ${graph.describeCreated(result.created)}. ${canvas}`;
}
