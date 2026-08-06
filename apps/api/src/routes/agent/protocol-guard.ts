const GENERATION_TOOL_NAMES = new Set(["generate_image", "generate_video", "create_character"]);
const SERVER_GENERATION_TASK_MARKER = /\[Generation task\b[^\]\r\n]*\]/i;
const STREAMED_MARKER_PREFIXES = ["[generation task ", "[generation task]"];

export type AgentProtocolViolation =
  | "SERVER_TASK_MARKER_WITHOUT_TOOL"
  | "TOOL_USE_STOP_BUT_NO_TOOLS"
  | "GENERATION_REQUESTED_WITHOUT_TOOL";

const GENERATION_REQUEST_PATTERNS = [
  /出图/i,
  /生图/i,
  /生成图(?:片|像)?/i,
  /生成(?:一张|个|幅|套)?(?:图片|图像|海报|封面|插画|壁纸|头像|logo|banner|画面)/i,
  /生成视频/i,
  /(?:出|做|拍)(?:个|一)?视频/i,
  /画(?:一张|个|幅)/i,
  /(?:图片|图像|海报|封面|插画|壁纸|头像|视频)生成/i,
];

const GENERATION_REQUEST_EXCLUSIONS = [
  /不要生成/i,
  /别生成/i,
  /不用生成/i,
  /先别生成/i,
  /不要出图/i,
  /别出图/i,
  /不用出图/i,
  /先别出图/i,
  /不要生图/i,
  /别生图/i,
  /不用生图/i,
];

const CLARIFYING_QUESTION_PATTERNS = [
  /[?？]/,
  /什么(?:内容|主题|风格|图片|画面|东西|要求)/,
  /哪个/,
  /哪张/,
  /请(?:告诉|说|给)/,
  /告诉我/,
  /想要(?:什么|哪)/,
  /可以吗/,
  /行吗/,
];

function hasGenerationIntent(message: string): boolean {
  if (GENERATION_REQUEST_EXCLUSIONS.some((pattern) => pattern.test(message))) return false;
  return GENERATION_REQUEST_PATTERNS.some((pattern) => pattern.test(message));
}

/**
 * True when the user message asks for image or video generation (and does not
 * explicitly decline it). Used to force the generation tool choice and to flag
 * turns where the model ignored an explicit generation request.
 */
export function detectGenerationIntent(message: string): boolean {
  return hasGenerationIntent(message);
}

const VIDEO_GENERATION_PATTERNS = GENERATION_REQUEST_PATTERNS.filter((pattern) =>
  /视频/.test(pattern.source),
);
const IMAGE_GENERATION_PATTERNS = GENERATION_REQUEST_PATTERNS.filter(
  (pattern) => !/视频/.test(pattern.source),
);

export function pickGenerationToolName(
  message: string,
): "generate_image" | "generate_video" | null {
  const hasVideo = VIDEO_GENERATION_PATTERNS.some((pattern) => pattern.test(message));
  const hasImage = IMAGE_GENERATION_PATTERNS.some((pattern) => pattern.test(message));
  if (hasVideo && !hasImage) return "generate_video";
  if (hasImage && !hasVideo) return "generate_image";
  // Both requested, or intent detected without a specific kind: default to
  // image. The provider still receives the full tool set and can also call
  // the video tool when the request genuinely asks for both.
  return "generate_image";
}

function askedClarifyingQuestion(rawText: string): boolean {
  return CLARIFYING_QUESTION_PATTERNS.some((pattern) => pattern.test(rawText));
}

export function detectAgentProtocolViolation(input: {
  rawText: string;
  stopReason: string;
  toolNames: string[];
  userMessage?: string;
}): AgentProtocolViolation | null {
  if (input.stopReason === "tool_use" && input.toolNames.length === 0) {
    return "TOOL_USE_STOP_BUT_NO_TOOLS";
  }
  if (
    SERVER_GENERATION_TASK_MARKER.test(input.rawText) &&
    !input.toolNames.some((name) => GENERATION_TOOL_NAMES.has(name))
  ) {
    return "SERVER_TASK_MARKER_WITHOUT_TOOL";
  }
  if (
    input.userMessage &&
    hasGenerationIntent(input.userMessage) &&
    !input.toolNames.some((name) => GENERATION_TOOL_NAMES.has(name)) &&
    !askedClarifyingQuestion(input.rawText) &&
    input.rawText.trim().length > 0
  ) {
    return "GENERATION_REQUESTED_WITHOUT_TOOL";
  }
  return null;
}

export function stripServerGenerationTaskClaims(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => !SERVER_GENERATION_TASK_MARKER.test(line))
    .join("\n")
    .trim();
}

export function createServerClaimStreamFilter() {
  let pending = "";
  let dropping = false;

  return {
    write(text: string): string {
      let visible = "";
      for (const character of text) {
        if (dropping) {
          if (character === "\n") {
            dropping = false;
            visible += character;
          }
          continue;
        }

        pending += character;
        while (pending) {
          const normalized = pending.toLowerCase();
          if (STREAMED_MARKER_PREFIXES.includes(normalized)) {
            pending = "";
            dropping = true;
            break;
          }
          if (STREAMED_MARKER_PREFIXES.some((prefix) => prefix.startsWith(normalized))) break;
          visible += pending[0];
          pending = pending.slice(1);
        }
      }
      return visible;
    },
    flush(): string {
      const visible = dropping ? "" : pending;
      pending = "";
      dropping = false;
      return visible;
    },
  };
}

export function createServerClaimFilteringWriter(stream: {
  writeSSE: (event: { event: string; data: string }) => Promise<void>;
}) {
  const filter = createServerClaimStreamFilter();
  const flush = async () => {
    const text = filter.flush();
    if (text) {
      await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text }) });
    }
  };

  return {
    async writeSSE(event: { event: string; data: string }) {
      if (event.event === "message_delta") {
        const text = filter.write((JSON.parse(event.data) as { text: string }).text);
        if (text) {
          await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text }) });
        }
        return;
      }
      if (event.event === "text_segment_end") await flush();
      await stream.writeSSE(event);
    },
    flush,
  };
}

export function buildProtocolCorrectionContent(
  violation: AgentProtocolViolation,
  tools: Array<{ toolUseId: string }>,
  assistantContent: unknown[] = [],
): string | Array<{ type: "tool_result"; tool_use_id: string; content: string; is_error: true }> {
  const content = buildAgentProtocolCorrectionText(violation);
  const toolUseIds = new Set(tools.map((tool) => tool.toolUseId));
  for (const block of assistantContent) {
    if (!block || typeof block !== "object") continue;
    const record = block as { type?: unknown; id?: unknown };
    if (record.type === "tool_use" && typeof record.id === "string") toolUseIds.add(record.id);
  }
  if (toolUseIds.size === 0) return content;
  return Array.from(toolUseIds, (toolUseId) => ({
    type: "tool_result",
    tool_use_id: toolUseId,
    content,
    is_error: true,
  }));
}

export function buildAgentProtocolCorrectionText(violation: AgentProtocolViolation): string {
  if (violation === "TOOL_USE_STOP_BUT_NO_TOOLS") {
    return "[System correction: Your previous response ended with tool_use but contained no valid tool call. Re-evaluate the original request and return either a valid tool call or a normal text response.]";
  }
  if (violation === "GENERATION_REQUESTED_WITHOUT_TOOL") {
    return "[System correction: The user explicitly requested image or video generation, but you responded without calling a generation tool. Re-evaluate the original request. If you have enough information, call generate_image or generate_video now. If critical information is missing, ask one concise clarifying question. Never promise generation without a tool call.]";
  }
  return "[System correction: Generation task IDs and statuses are server-owned. Your previous response claimed a task without calling a generation tool. Re-evaluate the original request. If generation is required, call the correct tool; otherwise answer normally. Never invent task IDs or statuses.]";
}
