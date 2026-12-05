import Anthropic from "@anthropic-ai/sdk";
import {
  type FlowAgentPlanRequest,
  type FlowAgentPlanResponse,
  type FlowTextGenerateRequest,
  type FlowTextGenerateResponse,
  flowAgentPlanResponseSchema,
  flowTextGenerateResponseSchema,
} from "@repo/shared";
import OpenAI from "openai";
import { env } from "../../env";

export interface FlowLlmCredentials {
  anthropicApiKey?: string;
  anthropicBaseUrl?: string;
  anthropicModel?: string;
  deepseekApiKey?: string;
  deepseekBaseUrl?: string;
  deepseekModel?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiModel?: string;
}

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

const FLOW_LLM_TIMEOUT_MS = 90_000;

const FLOW_TEXT_TOOL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["text"],
  properties: {
    text: {
      type: "string",
      description:
        "The generated or refined text content for the flow node, written in the exact language of the user's instruction.",
    },
    shots: {
      type: "array",
      description:
        "Optional list of concrete storyboard shots when the user asks for a storyboard breakdown.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "prompt", "mediaType"],
        properties: {
          title: { type: "string" },
          prompt: { type: "string" },
          mediaType: { type: "string", enum: ["image", "video"] },
        },
      },
    },
  },
} as const;

const FLOW_PLAN_TOOL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "operations"],
  properties: {
    reply: {
      type: "string",
      description:
        "Concise reply explaining what was added or updated on the workflow canvas, in the exact language of the user's message.",
    },
    operations: {
      type: "array",
      description:
        "Ordered list of typed graph operations to execute on the node flow canvas. Use add_node first, then connect using existing node IDs or newly created refIds.",
      items: {
        type: "object",
        required: ["type"],
        properties: {
          type: {
            type: "string",
            enum: ["add_node", "connect", "update_text", "update_prompt"],
          },
          refId: { type: "string" },
          nodeType: { type: "string", enum: ["text", "image", "video", "audio"] },
          nodeId: { type: "string" },
          source: { type: "string" },
          target: { type: "string" },
          title: { type: "string" },
          text: { type: "string" },
          prompt: { type: "string" },
          column: { type: "integer" },
          row: { type: "integer" },
        },
      },
    },
  },
} as const;

type ResolvedTransport =
  | { kind: "openai"; apiKey: string; baseURL: string; model: string }
  | { kind: "anthropic"; apiKey: string; baseURL: string; model: string };

export function resolveFlowLlmTransport(
  overrides?: FlowLlmCredentials,
): ResolvedTransport | null {
  // Explicit user-supplied BYOK credentials always take precedence over server env defaults.
  if (overrides?.deepseekApiKey?.trim()) {
    return {
      kind: "openai",
      apiKey: overrides.deepseekApiKey.trim(),
      baseURL: overrides.deepseekBaseUrl || env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
      model: overrides.deepseekModel || env.DEEPSEEK_MODEL || "deepseek-chat",
    };
  }
  if (overrides?.anthropicApiKey?.trim()) {
    return {
      kind: "anthropic",
      apiKey: overrides.anthropicApiKey.trim(),
      baseURL: overrides.anthropicBaseUrl || env.ANTHROPIC_BASE_URL || "https://api.anthropic.com",
      model: overrides.anthropicModel || env.ANTHROPIC_MODEL || "claude-sonnet-4-6",
    };
  }
  if (overrides?.openaiApiKey?.trim()) {
    return {
      kind: "openai",
      apiKey: overrides.openaiApiKey.trim(),
      baseURL:
        overrides.openaiBaseUrl || process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
      model: overrides.openaiModel || process.env.OPENAI_MODEL || "gpt-4o-mini",
    };
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const deepseekKey = env.DEEPSEEK_API_KEY?.trim();
  const anthropicKey = env.ANTHROPIC_API_KEY?.trim();

  if (env.AGENT_MODEL_PROTOCOL === "anthropic-messages" && anthropicKey) {
    return {
      kind: "anthropic",
      apiKey: anthropicKey,
      baseURL: env.ANTHROPIC_BASE_URL || "https://api.anthropic.com",
      model: env.ANTHROPIC_MODEL || "claude-sonnet-4-6",
    };
  }

  if (deepseekKey) {
    return {
      kind: "openai",
      apiKey: deepseekKey,
      baseURL: env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
      model: env.DEEPSEEK_MODEL || "deepseek-chat",
    };
  }

  if (anthropicKey) {
    return {
      kind: "anthropic",
      apiKey: anthropicKey,
      baseURL: env.ANTHROPIC_BASE_URL || "https://api.anthropic.com",
      model: env.ANTHROPIC_MODEL || "claude-sonnet-4-6",
    };
  }

  if (openaiKey) {
    return {
      kind: "openai",
      apiKey: openaiKey,
      baseURL: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    };
  }

  return null;
}

async function callStructuredTool(input: {
  transport: ResolvedTransport;
  systemPrompt: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  toolName: string;
  toolDescription: string;
  parameters: Record<string, unknown>;
}): Promise<unknown> {
  if (input.transport.kind === "anthropic") {
    const client = new Anthropic({
      apiKey: input.transport.apiKey,
      authToken: null,
      baseURL: input.transport.baseURL,
      timeout: FLOW_LLM_TIMEOUT_MS,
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
      messages: input.messages,
    });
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
    baseURL: input.transport.baseURL,
    timeout: FLOW_LLM_TIMEOUT_MS,
  });
  const response = await client.chat.completions.create({
    model: input.transport.model,
    max_tokens: 4096,
    messages: [{ role: "system", content: input.systemPrompt }, ...input.messages],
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
  const call = response.choices[0]?.message?.tool_calls?.find(
    (entry) => entry.type === "function" && entry.function.name === input.toolName,
  );
  if (!call || call.type !== "function") {
    throw new Error(`Model did not return required tool call ${input.toolName}`);
  }
  return JSON.parse(call.function.arguments);
}

function buildTextSystemPrompt(mode: FlowTextGenerateRequest["mode"], shotCount?: number): string {
  const modeGuidance: Record<FlowTextGenerateRequest["mode"], string> = {
    generate:
      "Write concise, high-craft visual copy, creative brief, or image/video prompt directly usable in downstream visual generation nodes.",
    refine:
      "Rewrite and sharpen the current text into a clean, vivid, production-ready generation prompt preserving the user's subject, lighting, composition, and constraints.",
    expand:
      "Expand the outline into concrete, filmable visual beats with specific subjects, framing, camera motion, lighting, and material texture.",
    storyboard: `Break the concept into ${shotCount ?? 4} cohesive storyboard shots. Put a readable summary in "text" AND populate "shots" with ${shotCount ?? 4} concrete image/video prompts that preserve character, wardrobe, and palette consistency across shots.`,
  };

  return [
    "You are Berryon's Flow Text Assistant inside a visual node-based AI canvas.",
    "Always write every field in the exact language of the user's instruction (English for English, Chinese for Chinese, Japanese for Japanese, Korean for Korean).",
    modeGuidance[mode],
    "Always invoke the emit_flow_text tool with structured output.",
  ].join("\n");
}

function buildFlowPlanSystemPrompt(): string {
  return [
    "You are Berryon Flow Agent inside a node-based AI creative workflow canvas (image, video, text, and audio nodes connected left-to-right).",
    "Always respond in the exact language of the user's latest message.",
    "Design practical, runnable visual workflows using the emit_flow_plan tool:",
    "- Use `add_node` with clean short `refId` values (e.g. `brief`, `shot1_img`, `shot1_vid`, `voiceover`), logical `column` (0 = script/brief, 1 = keyframe images, 2 = video shots, 3 = audio/voiceover) and `row` (0, 1, 2...) indices.",
    "- Every `image` and `video` node MUST include a vivid, concrete `prompt` ready to generate immediately.",
    "- Every `text` node MUST include usable `text` content.",
    "- Use `connect` edges to wire upstream nodes (text briefs, keyframe images) into downstream nodes (image variations, image-to-video shots). Never connect a node to itself or create cycles.",
    "- When the user selects existing nodes and asks to iterate or extend them, reference those existing `nodeId` values directly in `connect`, `update_text`, or `update_prompt`.",
    "- Keep workflows focused (typically 2 to 8 nodes per request) so every node adds clear visual value.",
  ].join("\n");
}

export function createDefaultFlowAiExecutor(): FlowAiExecutor {
  return {
    async generateText(input, credentials) {
      const transport = resolveFlowLlmTransport(credentials);
      if (!transport) {
        throw new Error(
          "No LLM provider key is configured. Add DEEPSEEK_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY (or set your BYOK key in Settings).",
        );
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

      const raw = await callStructuredTool({
        transport,
        systemPrompt: buildTextSystemPrompt(input.mode, input.shotCount),
        messages: [{ role: "user", content: contextBlocks.join("\n\n") }],
        toolName: "emit_flow_text",
        toolDescription: "Return the generated node text and optional storyboard shots.",
        parameters: FLOW_TEXT_TOOL_SCHEMA,
      });

      const parsed = flowTextGenerateResponseSchema.safeParse(raw);
      if (!parsed.success) {
        throw new Error(`Invalid structured text response: ${parsed.error.message}`);
      }
      return parsed.data;
    },

    async planGraph(input, credentials) {
      const transport = resolveFlowLlmTransport(credentials);
      if (!transport) {
        throw new Error(
          "No LLM provider key is configured. Add DEEPSEEK_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY (or set your BYOK key in Settings).",
        );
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
