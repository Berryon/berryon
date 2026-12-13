import { BlockList, isIP } from "node:net";
import Anthropic from "@anthropic-ai/sdk";
import {
  type FlowAgentPlanRequest,
  type FlowAgentPlanResponse,
  type FlowTextGenerateRequest,
  type FlowTextGenerateResponse,
  flowAgentPlanResponseSchema,
  flowTextGenerateResponseSchema,
  MAX_UPLOAD_SIZE,
} from "@repo/shared";
import OpenAI from "openai";
import { env } from "../../env";
import {
  LLM_NOT_CONFIGURED_MESSAGE,
  type LlmByokCredentials,
  resolveLlmProvider,
} from "../../lib/agent-model/llm-provider";
import { createOpenAIResponsesAdapter } from "../../lib/agent-model/openai-responses-adapter";
import type { AgentModelToolInputSchema } from "../../lib/agent-model/types";
import { prepareImage } from "../../lib/image-processing";
import { mediaResourceKey } from "../../lib/media-resource-access";
import { readR2Bytes } from "../../lib/r2";
import { isSelfHostLocalMediaUrl } from "../../lib/resolve-upstream-media-url";

export type FlowLlmCredentials = LlmByokCredentials;

export interface FlowAiExecutor {
  generateText(
    input: FlowTextGenerateRequest,
    credentials?: FlowLlmCredentials,
  ): Promise<FlowTextGenerateResponse>;
  planGraph(
    input: FlowAgentPlanRequest,
    credentials?: FlowLlmCredentials,
  ): Promise<FlowAgentPlanResponse>;
}

export class FlowLlmNotConfiguredError extends Error {
  constructor(message = LLM_NOT_CONFIGURED_MESSAGE) {
    super(message);
    this.name = "FlowLlmNotConfiguredError";
  }
}

export class FlowLlmAuthError extends Error {
  constructor(message = "The configured LLM API key was rejected by the provider.") {
    super(message);
    this.name = "FlowLlmAuthError";
  }
}

export class FlowLlmInvalidBaseUrlError extends Error {
  constructor(message = "Custom LLM base URL is invalid or not allowed.") {
    super(message);
    this.name = "FlowLlmInvalidBaseUrlError";
  }
}

const FLOW_LLM_TIMEOUT_MS = 90_000;
const FLOW_LLM_MAX_RETRIES = 1;

export async function resolveFlowVisionImageUrl(rawUrl: string): Promise<string> {
  if (!isSelfHostLocalMediaUrl(rawUrl)) return rawUrl;
  const rawBytes = await readR2Bytes(mediaResourceKey(rawUrl), MAX_UPLOAD_SIZE);
  const prepared = await prepareImage(rawBytes, {
    format: "jpeg-or-png",
    resizeMaxDimension: 1536,
    maxBytes: 3 * 1024 * 1024,
  });
  return `data:${prepared.mimeType};base64,${prepared.data.toString("base64")}`;
}

const OFFICIAL_ENDPOINTS = {
  deepseek: { baseURL: "https://api.deepseek.com", model: "deepseek-chat" },
  anthropic: { baseURL: "https://api.anthropic.com", model: "claude-sonnet-4-6" },
  openai: { baseURL: "https://api.openai.com/v1", model: "gpt-4o-mini" },
} as const;

const INTERNAL_HOSTNAMES = new Set(["localhost", "s3", "minio", "postgres", "api", "worker"]);

const PRIVATE_BLOCKLIST = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
] as const) {
  PRIVATE_BLOCKLIST.addSubnet(address, prefix, "ipv4");
}
for (const [address, prefix] of [
  ["::", 96],
  ["::1", 128],
  ["::ffff:0:0", 96],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
  ["64:ff9b::", 96],
  ["2002::", 16],
] as const) {
  PRIVATE_BLOCKLIST.addSubnet(address, prefix, "ipv6");
}

function isSelfHostMode(): boolean {
  return (
    process.env.SELF_HOST_MODE === "true" ||
    process.env.SELF_HOST_MODE === "1" ||
    env.SELF_HOST_MODE
  );
}

/**
 * Validates that a custom LLM base URL cannot target internal/private networks,
 * non-HTTP(S) schemes, credentials/query/fragments, or plain HTTP outside self-host mode.
 */
export function assertSafeCustomBaseUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new FlowLlmInvalidBaseUrlError();
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new FlowLlmInvalidBaseUrlError();
  }
  if (parsed.protocol !== "https:" && !isSelfHostMode()) {
    throw new FlowLlmInvalidBaseUrlError();
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new FlowLlmInvalidBaseUrlError();
  }

  const host = parsed.hostname
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^\[|\]$/g, "");
  if (!host) {
    throw new FlowLlmInvalidBaseUrlError();
  }
  if (
    INTERNAL_HOSTNAMES.has(host) ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new FlowLlmInvalidBaseUrlError();
  }

  const ipVersion = isIP(host);
  if (ipVersion && PRIVATE_BLOCKLIST.check(host, ipVersion === 6 ? "ipv6" : "ipv4")) {
    throw new FlowLlmInvalidBaseUrlError();
  }

  return parsed.href.replace(/\/+$/, "");
}

export const FLOW_TEXT_TOOL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["text"],
  properties: {
    text: {
      type: "string",
      minLength: 1,
      maxLength: 12_000,
      description:
        "The generated or refined text content for the flow node, written in the requested output language.",
    },
    shots: {
      type: "array",
      maxItems: 8,
      description:
        "Optional list of concrete storyboard shots when the user asks for a storyboard breakdown.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "prompt", "mediaType"],
        properties: {
          title: { type: "string", minLength: 1, maxLength: 120 },
          prompt: { type: "string", minLength: 1, maxLength: 4_000 },
          mediaType: { type: "string", enum: ["image", "video"] },
        },
      },
    },
  },
} satisfies AgentModelToolInputSchema;

export const FLOW_PLAN_TOOL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "operations"],
  properties: {
    reply: {
      type: "string",
      minLength: 1,
      maxLength: 4_000,
      description:
        "Concise reply explaining what was added or updated on the workflow canvas, in the exact language of the user's message.",
    },
    operations: {
      type: "array",
      maxItems: 40,
      description:
        "Ordered list of typed graph operations to execute on the node flow canvas. Use add_node first, then connect image reference edges using existing node IDs or newly created refIds.",
      items: {
        anyOf: [
          {
            type: "object",
            additionalProperties: false,
            required: ["type", "refId", "nodeType"],
            properties: {
              type: { type: "string", enum: ["add_node"] },
              refId: { type: "string", minLength: 1, maxLength: 64 },
              nodeType: { type: "string", enum: ["text", "image", "video", "audio"] },
              title: { type: "string", maxLength: 120 },
              text: { type: "string", maxLength: 12_000 },
              prompt: { type: "string", maxLength: 4_000 },
              column: { type: "integer", minimum: 0, maximum: 8 },
              row: { type: "integer", minimum: 0, maximum: 12 },
            },
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["type", "source", "target"],
            properties: {
              type: { type: "string", enum: ["connect"] },
              source: { type: "string", minLength: 1, maxLength: 128 },
              target: { type: "string", minLength: 1, maxLength: 128 },
            },
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["type", "nodeId", "text"],
            properties: {
              type: { type: "string", enum: ["update_text"] },
              nodeId: { type: "string", minLength: 1, maxLength: 128 },
              text: { type: "string", maxLength: 12_000 },
              title: { type: "string", maxLength: 120 },
            },
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["type", "nodeId", "prompt"],
            properties: {
              type: { type: "string", enum: ["update_prompt"] },
              nodeId: { type: "string", minLength: 1, maxLength: 128 },
              prompt: { type: "string", maxLength: 4_000 },
              title: { type: "string", maxLength: 120 },
            },
          },
        ],
      },
    },
  },
} satisfies AgentModelToolInputSchema;

type ResolvedTransport =
  | {
      kind: "openai";
      vendor: "openai" | "deepseek";
      apiKey: string;
      baseURL: string;
      model: string;
    }
  | { kind: "anthropic"; apiKey: string; baseURL: string; model: string };

export function resolveFlowLlmTransport(overrides?: FlowLlmCredentials): ResolvedTransport | null {
  const choice = resolveLlmProvider(env, overrides);
  if (!choice) return null;
  if (choice.protocol === "anthropic") {
    return {
      kind: "anthropic",
      apiKey: choice.apiKey,
      baseURL: choice.baseURL || OFFICIAL_ENDPOINTS.anthropic.baseURL,
      model: choice.model || OFFICIAL_ENDPOINTS.anthropic.model,
    };
  }
  const vendor = choice.vendor === "deepseek" ? "deepseek" : "openai";
  return {
    kind: "openai",
    vendor,
    apiKey: choice.apiKey,
    baseURL: choice.baseURL || OFFICIAL_ENDPOINTS[vendor].baseURL,
    model: choice.model || OFFICIAL_ENDPOINTS[vendor].model,
  };
}

function isUpstreamAuthFailure(error: unknown): boolean {
  if (error instanceof Anthropic.APIError || error instanceof OpenAI.APIError) {
    return error.status === 401 || error.status === 403;
  }
  const status = (error as { status?: unknown } | null)?.status;
  return status === 401 || status === 403;
}

function usesMaxCompletionTokens(model: string): boolean {
  const baseModel = model.split("/").pop() ?? model;
  return /^(?:gpt-5|o\d|o-)/i.test(baseModel);
}

function toAnthropicImageBlock(url: string): Anthropic.ImageBlockParam {
  const match = /^data:(image\/(?:jpeg|png|gif|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if (!match) return { type: "image", source: { type: "url", url } };
  return {
    type: "image",
    source: {
      type: "base64",
      media_type: match[1] as Anthropic.Base64ImageSource["media_type"],
      data: match[2],
    },
  };
}

type StructuredTool = {
  transport: ResolvedTransport;
  systemPrompt: string;
  toolName: string;
  toolDescription: string;
  parameters: AgentModelToolInputSchema;
};

type VisionToolInput = StructuredTool & { vision: { contextText: string; images: string[] } };
type TextToolInput = StructuredTool & {
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  vision?: never;
};

async function callDeepSeekVision(client: OpenAI, input: VisionToolInput) {
  const { vision } = input;
  const adapter = createOpenAIResponsesAdapter({
    client,
    model: "deepseek-flash",
    provider: "deepseek",
  });
  const session = adapter.createSession({
    system: [{ text: input.systemPrompt }],
    initialMessages: [
      {
        role: "user",
        content: [
          { type: "text", text: vision.contextText },
          ...vision.images.map((url) => ({ type: "image" as const, url })),
        ],
      },
    ],
    tools: [
      { name: input.toolName, description: input.toolDescription, inputSchema: input.parameters },
    ],
    requiredToolName: input.toolName,
    maxOutputTokens: 4096,
    disableParallelToolCalls: true,
  });
  const completion = await session
    .streamTurn({ signal: AbortSignal.timeout(FLOW_LLM_TIMEOUT_MS) })
    .final();
  if (
    completion.finishReason === "max_tokens" ||
    completion.providerFinishReason === "max_output_tokens"
  ) {
    throw new Error(`Model response for ${input.toolName} was truncated at max_tokens`);
  }
  const call = completion.toolCalls.find((entry) => entry.name === input.toolName);
  if (!call) throw new Error(`Model did not return required tool call ${input.toolName}`);
  return call.input;
}

async function callStructuredTool(input: TextToolInput | VisionToolInput): Promise<unknown> {
  const safeBaseUrl = assertSafeCustomBaseUrl(input.transport.baseURL);
  const { vision } = input;

  try {
    if (input.transport.kind === "anthropic") {
      const client = new Anthropic({
        apiKey: input.transport.apiKey,
        authToken: null,
        baseURL: safeBaseUrl,
        timeout: FLOW_LLM_TIMEOUT_MS,
        maxRetries: FLOW_LLM_MAX_RETRIES,
      });
      const response = await client.messages.create({
        model: input.transport.model,
        max_tokens: 4096,
        system: input.systemPrompt,
        tools: [
          {
            name: input.toolName,
            description: input.toolDescription,
            input_schema: input.parameters as Anthropic.Tool.InputSchema,
          },
        ],
        tool_choice: { type: "tool", name: input.toolName },
        messages: vision
          ? [
              {
                role: "user",
                content: [
                  { type: "text", text: vision.contextText },
                  ...vision.images.map(toAnthropicImageBlock),
                ],
              },
            ]
          : input.messages,
      });
      if (response.stop_reason === "max_tokens") {
        throw new Error(`Model response for ${input.toolName} was truncated at max_tokens`);
      }
      const toolBlock = response.content.find(
        (block): block is Anthropic.ToolUseBlock =>
          block.type === "tool_use" && block.name === input.toolName,
      );
      if (!toolBlock) {
        throw new Error(`Model did not return required tool call ${input.toolName}`);
      }
      return toolBlock.input;
    }

    const client = new OpenAI({
      apiKey: input.transport.apiKey,
      baseURL: safeBaseUrl,
      timeout: FLOW_LLM_TIMEOUT_MS,
      maxRetries: FLOW_LLM_MAX_RETRIES,
    });
    if (vision && input.transport.vendor === "deepseek") {
      return await callDeepSeekVision(client, input);
    }
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = vision
      ? [
          {
            role: "user",
            content: [
              { type: "text", text: vision.contextText },
              ...vision.images.map((url) => ({ type: "image_url" as const, image_url: { url } })),
            ],
          },
        ]
      : input.messages;
    const tokenBudget = usesMaxCompletionTokens(input.transport.model)
      ? { max_completion_tokens: 4096 }
      : { max_tokens: 4096 };
    const response = await client.chat.completions.create({
      model: input.transport.model,
      ...tokenBudget,
      messages: [{ role: "system", content: input.systemPrompt }, ...messages],
      tools: [
        {
          type: "function",
          function: {
            name: input.toolName,
            description: input.toolDescription,
            parameters: input.parameters,
          },
        },
      ],
      tool_choice: { type: "function", function: { name: input.toolName } },
    });
    const choice = response.choices[0];
    if (choice?.finish_reason === "length") {
      throw new Error(`Model response for ${input.toolName} was truncated at token limit`);
    }
    const call = choice?.message?.tool_calls?.find(
      (entry) => entry.type === "function" && entry.function.name === input.toolName,
    );
    if (call?.type !== "function") {
      throw new Error(`Model did not return required tool call ${input.toolName}`);
    }
    return JSON.parse(call.function.arguments);
  } catch (error) {
    if (isUpstreamAuthFailure(error)) {
      throw new FlowLlmAuthError();
    }
    throw error;
  }
}

function buildTextSystemPrompt(
  mode: FlowTextGenerateRequest["mode"],
  shotCount?: number,
  hasAttachedImages = false,
): string {
  const modeGuidance: Record<FlowTextGenerateRequest["mode"], string> = {
    generate:
      "Write concise, high-craft visual copy, creative brief, or image/video prompt directly usable in downstream visual generation nodes.",
    refine:
      "Rewrite, translate, or sharpen the current text into a clean, vivid, production-ready generation prompt preserving the user's subject, lighting, composition, and constraints.",
    expand:
      "Expand the outline into concrete, filmable visual beats with specific subjects, framing, camera motion, lighting, and material texture.",
    storyboard: `Break the concept into ${shotCount ?? 4} cohesive storyboard shots. Put a readable summary in "text" AND populate "shots" with ${shotCount ?? 4} concrete image/video prompts that preserve character, wardrobe, and palette consistency across shots.`,
  };

  const languageRule =
    mode === "refine"
      ? "Write in the target language requested by the user's instruction (for example, output English when asked to translate to English); if no target language is requested, match the language of the instruction or current text."
      : "Always write every field in the exact language of the user's instruction (English for English, Chinese for Chinese, Japanese for Japanese, Korean for Korean), unless the user explicitly requests translation into another language.";

  return [
    "You are Berryon's Flow Text Assistant inside a visual node-based AI canvas.",
    languageRule,
    modeGuidance[mode],
    hasAttachedImages
      ? "Upstream reference images are attached directly to the user message. Inspect their visual content (subject, composition, lighting, color palette, visible text, and style) directly when writing prompts, captions, copy, or storyboards. Non-image media entries (video/audio) only provide metadata or prompts."
      : "Media descriptions contain metadata or prompts only. Do not claim to have seen or heard media.",
    "Always invoke the emit_flow_text tool with structured output.",
  ].join("\n");
}

function buildFlowPlanSystemPrompt(): string {
  return [
    "You are Berryon Flow Agent inside a node-based AI creative workflow canvas (image, video, text, and audio nodes connected left-to-right).",
    "Always respond in the exact language of the user's latest message.",
    "Design practical, runnable visual workflows using the emit_flow_plan tool:",
    "- Use `add_node` with clean short `refId` values (e.g. `brief`, `shot1_img`, `shot1_vid`, `voiceover`), logical `column` (0 = script/brief, 1 = keyframe images, 2 = video shots, 3 = audio/voiceover) and `row` (0, 1, 2...) indices.",
    "- Every `image` and `video` node MUST include a vivid, concrete, self-contained `prompt` synthesized directly onto that node so it can generate immediately without reading text nodes.",
    "- Every `text` node MUST include usable `text` content for scripts, notes, or creative briefs.",
    "- Connect text to image, video or audio for prompt input, image to image or video for visual references, and video or audio to video for models supporting those references. Text nodes accept upstream text and media descriptions. Avoid duplicating upstream text in local prompts.",
    "- Never connect a node to itself or create cycles.",
    "- When the user selects existing nodes and asks to iterate or extend them, reference those existing `nodeId` values directly in `connect`, `update_text`, or `update_prompt`.",
    "- Keep workflows focused (typically 2 to 8 nodes per request) so every node adds clear visual value.",
  ].join("\n");
}

function canRetryWithoutImages(transport: ResolvedTransport, error: unknown): boolean {
  if (transport.kind !== "openai" || error instanceof FlowLlmAuthError) return false;
  const status = (error as { status?: unknown } | null)?.status;
  if (transport.vendor === "openai") return status === 400 || status === 422;
  if (typeof status === "number")
    return status === 400 || status === 404 || status === 405 || status === 415 || status === 422;
  // A Responses stream can report an unsupported feature without an HTTP error status.
  return (
    error instanceof Error && /unsupported|not supported|does not support/i.test(error.message)
  );
}

export function createDefaultFlowAiExecutor(options?: {
  resolveImageUrl?: (url: string) => Promise<string>;
}): FlowAiExecutor {
  const resolveImageUrl = options?.resolveImageUrl ?? resolveFlowVisionImageUrl;
  return {
    async generateText(input, credentials) {
      const transport = resolveFlowLlmTransport(credentials);
      if (!transport) {
        throw new FlowLlmNotConfiguredError();
      }

      const contextBlocks: string[] = [];
      if (input.upstreamTexts.length > 0) {
        contextBlocks.push(
          `Upstream connected node text:\n${input.upstreamTexts
            .map((entry, idx) => `[Upstream ${idx + 1}]\n${entry}`)
            .join("\n\n")}`,
        );
      }
      if (input.currentText?.trim()) {
        contextBlocks.push(`Current text in this node:\n${input.currentText.trim()}`);
      }
      contextBlocks.push(`User instruction:\n${input.instruction}`);

      const contextText = contextBlocks.join("\n\n");
      const rawImages = input.upstreamImages ?? [];
      const attachedImages = rawImages.length
        ? await Promise.all(rawImages.map(resolveImageUrl))
        : [];
      const tool = {
        transport,
        toolName: "emit_flow_text",
        toolDescription: "Return the generated node text and optional storyboard shots.",
        parameters: FLOW_TEXT_TOOL_SCHEMA,
      };
      const textOnly = () =>
        callStructuredTool({
          ...tool,
          systemPrompt: buildTextSystemPrompt(input.mode, input.shotCount),
          messages: [{ role: "user", content: contextText }],
        });
      let raw: unknown;
      if (attachedImages.length) {
        try {
          raw = await callStructuredTool({
            ...tool,
            systemPrompt: buildTextSystemPrompt(input.mode, input.shotCount, true),
            vision: { contextText, images: attachedImages },
          });
        } catch (error) {
          if (!canRetryWithoutImages(transport, error)) throw error;
          raw = await textOnly();
        }
      } else {
        raw = await textOnly();
      }

      const parsed = flowTextGenerateResponseSchema.safeParse(raw);
      if (!parsed.success) {
        throw new Error(`Invalid structured text response: ${parsed.error.message}`);
      }
      return parsed.data;
    },

    async planGraph(input, credentials) {
      const transport = resolveFlowLlmTransport(credentials);
      if (!transport) {
        throw new FlowLlmNotConfiguredError();
      }

      const canvasContext = JSON.stringify(
        {
          selectedNodeIds: input.selectedNodeIds,
          nodes: input.nodes,
          edges: input.edges,
        },
        null,
        2,
      );
      const messages: Array<{ role: "user" | "assistant"; content: string }> = [
        ...input.history,
        {
          role: "user",
          content: `Current Flow canvas state:\n${canvasContext}\n\nUser request:\n${input.message}`,
        },
      ];

      const raw = await callStructuredTool({
        transport,
        systemPrompt: buildFlowPlanSystemPrompt(),
        messages,
        toolName: "emit_flow_plan",
        toolDescription: "Return a concise reply and typed node-flow graph operations.",
        parameters: FLOW_PLAN_TOOL_SCHEMA,
      });

      const parsed = flowAgentPlanResponseSchema.safeParse(raw);
      if (!parsed.success) {
        throw new Error(`Invalid structured flow plan: ${parsed.error.message}`);
      }
      return parsed.data;
    },
  };
}
