import {
  type AgentToolDefinition,
  AUDIO_CLIP_MODELS,
  DEFAULT_FILM_VOICE,
  type FlowAgentEditResult,
  type FlowAgentRunReceipt,
  type FlowFilmEdit,
  type FlowMediaEdit,
  flowAgentNodeTypeSchema,
  flowAgentOperationsSchema,
  flowMediaEditSchema,
  flowMediaOperations,
  isNodeFlowVoiceAvailable,
  MAX_FILM_LINES,
  MAX_FILM_SHOTS,
  MAX_FLOW_MEDIA_EDITS,
  MAX_NODE_FLOW_FILM_COMMENTS,
  NODE_FLOW_FILM_COMMENT_KINDS,
  nodeFlowFilmCommentSchema,
  type RequestFilmAudioAction,
  TTS_SPEED_MAX,
  TTS_SPEED_MIN,
  TTS_VOICES_MINIMAX,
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

const proposalFields = {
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
      "One or two sentences shown to the user with the request, in their language: what you changed first, or why nodes failed and what you fixed. Omit for a plain request. Never list the nodes or give a price: the card shows both. Do not mention the card or approval, and never say anything was requested, started or generated.",
    ),
};

const shotAlias = z.string().trim().min(1).max(64).describe("Video node id such as n3.");
const volume = z.number().min(0).max(100).nullish();
const filmComment = z.strictObject({
  kind: z
    .enum(NODE_FLOW_FILM_COMMENT_KINDS)
    .describe(
      "chat is the list at the bottom, float scrolls across the top, join announces a viewer, gift shows a present.",
    ),
  at: z.number().min(0).max(3_600).describe("Seconds within the source clip."),
  name: z.string().trim().max(24).nullish(),
  text: z.string().trim().max(60),
  icon: z.string().trim().max(8).nullish().describe("One emoji, for gifts."),
  count: z.number().int().min(1).max(99_999).nullish(),
});
const filmInput = z.strictObject({
  shots: z
    .array(
      z.strictObject({
        shot: shotAlias,
        start: z.number().nullish(),
        end: z.number().nullish(),
        narration: z
          .string()
          .trim()
          .max(300)
          .nullish()
          .describe("Caption text only. Empty clears it. This does not generate speech."),
        comments: z
          .array(filmComment)
          .max(MAX_NODE_FLOW_FILM_COMMENTS)
          .nullish()
          .describe(
            "Audience comments of a livestream film. The list replaces every comment on this shot, so send all that should stay.",
          ),
      }),
    )
    .max(MAX_FILM_SHOTS)
    .nullish()
    .describe(
      "For a new order or new clips send the full order. For trims or captions send just the changed shots. Start and end are seconds within the source clip.",
    ),
  removeShots: z
    .array(shotAlias)
    .max(MAX_FILM_SHOTS)
    .nullish()
    .describe("Only these shots leave the cut. Their nodes stay on the canvas."),
  transition: z.enum(["cut", "fade"]).nullish(),
  captions: z.boolean().nullish(),
  livestream: z
    .strictObject({
      enabled: z.boolean().nullish(),
      host: z.string().trim().max(24).nullish(),
      note: z.string().trim().max(24).nullish().describe("Small text under the host name."),
      viewers: z.string().trim().max(14).nullish(),
    })
    .nullish()
    .describe("Livestream look of the film. Turning it on makes comments visible."),
  musicVolume: volume,
  originalSoundVolume: volume,
  duckMusic: z.boolean().nullish().describe("Lower music during speech."),
  removeMusic: z.boolean().nullish(),
  removeVoice: z
    .array(shotAlias)
    .max(MAX_FILM_SHOTS)
    .nullish()
    .describe("Detach voiceovers from these shots."),
});

const musicLimits = AUDIO_CLIP_MODELS.music;
const voiceTones = {
  Wise_Woman: "mature woman, thoughtful",
  Friendly_Person: "warm, conversational",
  Deep_Voice_Man: "mature man, deep",
  Calm_Woman: "adult woman, calm",
  Casual_Guy: "young man, relaxed",
  Lively_Girl: "young woman, bright",
  Patient_Man: "adult man, gentle",
  Young_Knight: "young man, heroic",
  Determined_Man: "adult man, resolute",
  Lovely_Girl: "young woman, sweet",
  Elegant_Man: "adult man, refined",
  Inspirational_girl: "young woman, encouraging",
};
const audioInput = z.strictObject({
  lines: z
    .array(z.strictObject({ shot: shotAlias, text: z.string().trim().min(1).max(300) }))
    .max(MAX_FILM_LINES)
    .nullish()
    .describe("One spoken line per shot needing a new voiceover. Omit for music alone."),
  voice: z
    .enum(TTS_VOICES_MINIMAX.map(({ id }) => id))
    .nullish()
    .describe(
      "Omit to keep the film's voice, or to use Calm_Woman for a first voiceover. When the user or the film calls for another one choose " +
        TTS_VOICES_MINIMAX.map(({ id }) => `${id} (${voiceTones[id]})`).join(", "),
    ),
  speed: z.number().min(TTS_SPEED_MIN).max(TTS_SPEED_MAX).nullish(),
  music: z
    .strictObject({
      description: z.string().trim().min(1).max(musicLimits.maxText),
      seconds: z
        .number()
        .int()
        .min(musicLimits.minSeconds)
        .max(musicLimits.maxSeconds)
        .nullish()
        .describe("Defaults to film length rounded up within supported limits."),
      instrumental: z.boolean().nullish().describe("Defaults to true."),
    })
    .nullish(),
  ...proposalFields,
});

export const flowToolDefinitions: AgentToolDefinition[] = [
  defineAgentTool({
    name: "read_flow",
    description:
      "Read the full title, text, prompt and film narration of canvas nodes. The canvas index already lists every node and connection with long text shortened, so use this only when you need the complete wording before editing.",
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
      "Ask to generate image and video nodes. Only for an explicit request to generate, never as a follow-up to building or editing. The canvas prices the request and shows the user an approval card; nothing is generated or charged until they approve, unless they turned on automatic generation. Dependencies between the listed nodes run in order, so list a reference, its keyframes and their videos together when the user wants all of them. Nodes that already have a result are skipped unless regenerate is true.",
    inputSchema: z.object({
      nodeIds: z.array(z.string().min(1).max(64)).min(1).max(50).describe("Node ids such as n3."),
      regenerate: z
        .boolean()
        .nullish()
        .describe("true only when the user wants new results for nodes that already have one."),
      ...proposalFields,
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
  defineAgentTool({
    name: "edit_film",
    description:
      "Cut finished video clips, set captions, transitions and sound levels (0 to 100), or remove music or voiceovers for free. Use shot aliases such as n3. Omitted shots stay in the film unless listed in removeShots. Read the returned cut before requesting audio.",
    inputSchema: filmInput,
    execution: "client",
    mutatesCanvas: true,
    costsCredits: false,
    parallelSafe: false,
    renderHint: { labelKey: "canvas.agent.tools.editFlow", icon: "pencil", resultCard: "canvas" },
  }),
  defineAgentTool({
    name: "request_film_audio",
    description:
      "Propose paid voiceovers and music for the current cut in one approval card. Send only changed lines or music. To change voice, send the affected lines with their exact text. This ends your turn. Generation waits for approval unless the user turned on automatic generation.",
    inputSchema: audioInput,
    execution: "client",
    mutatesCanvas: true,
    costsCredits: true,
    parallelSafe: false,
    renderHint: { labelKey: "canvas.agent.tools.runNodes", icon: "play", resultCard: "none" },
  }),
];

export const flowCanvasTools = new Set(
  flowToolDefinitions
    .filter((tool) => tool.execution === "client" && tool.mutatesCanvas)
    .map((tool) => tool.name),
);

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
  state: FlowAgentRunReceipt["state"],
  language: CopyLanguageHint,
  media = false,
): string {
  const chinese = chineseCopyFor(language);
  if (state === "started") {
    if (media)
      return chinese
        ? "已开始编辑，结果会放在新节点里。"
        : "Editing has started. Results will appear in new nodes.";
    return chinese ? "已开始生成。" : "Generation has started.";
  }
  if (media)
    return chinese
      ? "确认后就开始编辑，原素材会保留。"
      : "Editing starts once you approve. Your originals stay in place.";
  return chinese ? "确认后就开始生成。" : "Generation starts once you approve.";
}

const SAYS_APPROVAL =
  /(?:确认|批准|同意)(?:后|之后|即可|就)|请[^。！？]{0,8}(?:确认|批准)|(?:once|after|when|until) (?:you|it is|it's) (?:approve|confirm)|(?:approve|confirm) (?:it|this|to|and|the)\b/iu;

export function flowRunReply(
  note: unknown,
  state: FlowAgentRunReceipt["state"],
  language: CopyLanguageHint,
  media = false,
): string {
  const notice = flowRunNotice(state, language, media);
  const said = typeof note === "string" ? note.replace(/[<>]/gu, " ").trim() : "";
  if (!said) return notice;
  if (SAYS_APPROVAL.test(said)) return state === "started" ? notice : said;
  return `${said}\n\n${notice}`;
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
  if ((toolName === "edit_media" || toolName === "request_film_audio") && result.run)
    return `[${toolName}] ${result.run.state === "started" ? "Started automatically" : "Waiting for approval"}. No finished result yet.`;
  return `[${toolName}] Applied. New node ids: ${graph.describeCreated(result.created)}. ${canvas}`;
}

function filmFailure(
  tool: Parameters<AgentToolHandler>[0],
  ctx: Parameters<AgentToolHandler>[2],
  error: string,
) {
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `[${tool.name}] Error: Nothing was applied or requested. ${error}`,
  });
  return { status: "error" as const, error, errorCode: MODEL_FLOW_EDIT_INVALID };
}

function resolveFilmEdit(graph: FlowGraphSession, input: z.infer<typeof filmInput>) {
  const context = graph.filmContext();
  if (!context.film) return { error: context.error };
  const { film, shots } = context;
  const {
    removeShots,
    removeVoice,
    musicVolume,
    originalSoundVolume,
    livestream,
    shots: changes,
    ...settings
  } = input;
  const removed = new Set(removeShots);
  for (const alias of [...removed, ...(removeVoice ?? [])]) {
    if (!shots.has(alias)) return { error: `Unknown shot "${alias}" in the current film.` };
  }
  const edit: FlowFilmEdit = withoutNulls(settings);
  if (musicVolume != null && film.music) edit.musicVolume = musicVolume / 100;
  if (originalSoundVolume != null) edit.shotAudioVolume = originalSoundVolume / 100;
  if (livestream) edit.live = withoutNulls(livestream);
  if (removeVoice?.some((alias) => removed.has(alias)))
    return { error: "Only remove voices from shots kept in the film." };
  if (removeVoice?.length) edit.removeVoice = removeVoice.map((alias) => shots.get(alias)!.nodeId);

  if (changes?.length || removed.size) {
    const updated = new Map<string, NonNullable<FlowFilmEdit["shots"]>[number]>();
    for (const { shot, start, end, narration, comments } of changes ?? []) {
      if (removed.has(shot))
        return { error: `Remove "${shot}" or include it in shots, never both.` };
      if (updated.has(shot)) return { error: `Shot "${shot}" appears twice.` };
      const current = shots.get(shot);
      const [{ node }] = graph.findMedia([shot]);
      if (!node) return { error: `Unknown shot "${shot}".` };
      if (!current && (node.type !== "video" || !node.mediaUrl))
        return { error: `"${shot}" needs a finished video clip first.` };
      if (start != null || end != null) {
        if (!current) return { error: `Add "${shot}" untrimmed first to read its source length.` };
        const from = start ?? current.trimStart;
        const to = end ?? current.trimEnd;
        if (
          from < 0 ||
          to > current.sourceSeconds ||
          from >= current.sourceSeconds ||
          to - from < 0.2 - 1e-9
        )
          return {
            error: `"${shot}" trim ${from}–${to} s must be within 0–${current.sourceSeconds} s and at least 0.2 s long. End must be after start.`,
          };
      }
      updated.set(shot, {
        nodeId: node.id,
        ...withoutNulls({ trimStart: start, trimEnd: end, narration }),
        ...(comments && {
          comments: comments.map((comment) =>
            nodeFlowFilmCommentSchema.parse(withoutNulls(comment)),
          ),
        }),
      });
    }
    const kept = [...shots.keys()].filter((alias) => !removed.has(alias));
    if (kept.every((alias) => updated.has(alias))) edit.shots = [...updated.values()];
    else {
      if ([...updated.keys()].some((alias) => !shots.has(alias)))
        return {
          error:
            "Include all retained shots in order when adding a clip. Use removeShots for removals.",
        };
      const order = kept.filter((alias) => updated.has(alias));
      if ([...updated.keys()].some((alias, index) => alias !== order[index]))
        return { error: "Send all retained shots in the new order to reorder the film." };
      edit.shots = kept.map((alias) => updated.get(alias) ?? { nodeId: shots.get(alias)!.nodeId });
    }
    if (!edit.shots.length) return { error: "Keep at least one shot in the film." };
  }
  if (!Object.keys(edit).length) return { error: "Specify a change to the film." };
  return { edit, expectedRevision: film.revision };
}

export const handleEditFilm: AgentToolHandler = async (tool, stream, ctx) => {
  if (!ctx.flowGraph) return filmFailure(tool, ctx, "No canvas.");
  const parsed = filmInput.safeParse(tool.input);
  if (!parsed.success) return filmFailure(tool, ctx, z.prettifyError(parsed.error));
  const result = resolveFilmEdit(ctx.flowGraph, parsed.data);
  if (!result.edit) return filmFailure(tool, ctx, result.error);
  await emitCanvasAction(stream, { _type: "edit_film", ...result }, ctx, tool);
  return { status: "dispatched" };
};

export const handleRequestFilmAudio: AgentToolHandler = async (tool, stream, ctx) => {
  const fail = (reason: string) => filmFailure(tool, ctx, reason);
  const context = ctx.flowGraph?.filmContext();
  if (!context?.film) return fail(context?.error ?? "No canvas.");
  const parsed = audioInput.safeParse(tool.input);
  if (!parsed.success) return fail(z.prettifyError(parsed.error));
  const { film, shots, totalSeconds } = context;
  const { lines, music, voice, speed, followUp } = parsed.data;
  if (!lines?.length && (!music || voice != null || speed != null))
    return fail("Send the spoken lines with their shot ids, or music alone.");
  const resolved: RequestFilmAudioAction["lines"] = [];
  for (const { shot, text } of lines ?? []) {
    const current = shots.get(shot);
    if (!current) return fail(`Unknown shot "${shot}" in the current film.`);
    if (resolved.some(({ nodeId }) => nodeId === current.nodeId))
      return fail(`Send one line for "${shot}".`);
    resolved.push({ nodeId: current.nodeId, text });
  }
  const selected =
    film.voice && (voice == null || voice === film.voice.voiceId)
      ? film.voice
      : { ...DEFAULT_FILM_VOICE, ...(voice && { voiceId: voice }) };
  if (resolved.length && !isNodeFlowVoiceAvailable(selected))
    return fail("The previous voice is unavailable. Choose a new voice.");
  const durationSeconds =
    music?.seconds ??
    Math.max(musicLimits.minSeconds, Math.min(musicLimits.maxSeconds, Math.ceil(totalSeconds)));
  await emitCanvasAction(
    stream,
    {
      _type: "request_film_audio",
      expectedRevision: film.revision,
      lines: resolved,
      ...(resolved.length && { voice: { ...selected, speed: speed ?? selected.speed } }),
      ...(music && {
        music: {
          description: music.description,
          durationSeconds,
          instrumental: music.instrumental ?? true,
        },
      }),
      ...(followUp?.trim() && { followUp: followUp.trim() }),
    },
    ctx,
    tool,
  );
  return { status: "dispatched" };
};
