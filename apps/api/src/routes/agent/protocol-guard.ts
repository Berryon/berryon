const GENERATION_TOOL_NAMES = new Set(["generate_image", "generate_video", "create_character"]);
const SERVER_GENERATION_TASK_MARKER = /\[Generation task\b[^\]\r\n]*\]/i;
const VERIFIED_ACTION_MARKER = /\[Verified prior server action:[^\]\r\n]*\]/i;
const STREAMED_MARKER_PREFIXES = ["[generation task ", "[generation task]"];
export const MAX_AGENT_PROTOCOL_CORRECTIONS = 2;
export const MAX_REQUIRED_TOOL_CORRECTIONS = 5;
const ACTION_CLAIM_WITHOUT_TOOL =
  /(?:我来|我会|我将|马上|现在)(?:帮你|为你)?(?:生成|创建|制作|添加|更新|修改|移动|删除|移除|排列|整理|选择|选中|画(?![面布])|写)|我(?:先)?把.{0,48}(?:追加|补充|生成|创建|添加|更新|修改|移动|删除|移除|排列|整理|选择|选中)|\b(?:i'll|i will|let me)\s+(?:help you\s+)?(?:generate|create|make|add|update|move|delete|remove|arrange|select|draw|write)\b/i;
const COMPLETION_CLAIM_WITHOUT_TOOL =
  /(?:已|已经)(?:成功)?(?:重新)?(?:生成|创建|添加|更新|修改|移动|删除|移除|排列|整理|选择|选中|放置|放在|完成)|\b(?:has|have|is|are)\s+been\s+(?:generated|created|added|updated|moved|deleted|removed|arranged|selected|completed)\b/i;
const TEXTUAL_TOOL_CALL =
  /(?:<tool\b[^>]*>\s*)?(?:call|调用)\s+(?:arrange_shapes|create_character|create_script|delete_shape|generate_image|generate_video|move_shape|select_shape|update_script)\b/i;
const INTERNAL_SHAPE_ID = /\bshape:[A-Za-z0-9_-]+\b/g;
const INTERNAL_POSITION =
  /[（(]?\s*(?:位置|坐标|position|coordinates?)\s*(?:为|是|[:：=]|at)?\s*(?:x\s*[:=]\s*)?-?\d+(?:\.\d+)?\s*[,，]\s*(?:y\s*[:=]\s*)?-?\d+(?:\.\d+)?\s*[）)]?/gi;
const INTERNAL_MOVE_POSITION =
  /((?:移动|挪|放置|排列))到\s*[（(]?\s*(?:x\s*[:=]\s*)?-?\d+(?:\.\d+)?\s*[,，]\s*(?:y\s*[:=]\s*)?-?\d+(?:\.\d+)?\s*[）)]?/gi;
const INTERNAL_TOOL_ERROR_LINE =
  /(?:参数|工具).{0,24}(?:格式|输入).{0,12}(?:错|错误|无效)|\b(?:invalid|malformed)\s+(?:tool\s+)?(?:input|arguments?)\b/i;

export type AgentProtocolViolation =
  | "SERVER_TASK_MARKER_WITHOUT_TOOL"
  | "TOOL_USE_STOP_BUT_NO_TOOLS"
  | "REQUIRED_TOOL_MISSING"
  | "ACTION_CLAIM_WITHOUT_TOOL"
  | "COMPLETION_CLAIM_WITHOUT_TOOL"
  | "TEXTUAL_TOOL_CALL"
  | "MALFORMED_MESSAGE_ENVELOPE";

export function getAgentProtocolCorrectionLimit(violation: AgentProtocolViolation): number {
  return violation === "REQUIRED_TOOL_MISSING"
    ? MAX_REQUIRED_TOOL_CORRECTIONS
    : MAX_AGENT_PROTOCOL_CORRECTIONS;
}

export function detectAgentProtocolViolation(input: {
  rawText: string;
  stopReason: string;
  toolNames: string[];
  requiredToolName?: string;
  hasSuccessfulToolResult?: boolean;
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
    countOccurrences(input.rawText, "<message>") !== countOccurrences(input.rawText, "</message>")
  ) {
    return "MALFORMED_MESSAGE_ENVELOPE";
  }
  if (input.requiredToolName && !input.toolNames.includes(input.requiredToolName)) {
    return "REQUIRED_TOOL_MISSING";
  }
  if (TEXTUAL_TOOL_CALL.test(input.rawText)) {
    return "TEXTUAL_TOOL_CALL";
  }
  if (input.toolNames.length === 0 && ACTION_CLAIM_WITHOUT_TOOL.test(input.rawText)) {
    return "ACTION_CLAIM_WITHOUT_TOOL";
  }
  if (
    input.toolNames.length === 0 &&
    !input.hasSuccessfulToolResult &&
    COMPLETION_CLAIM_WITHOUT_TOOL.test(input.rawText)
  ) {
    return "COMPLETION_CLAIM_WITHOUT_TOOL";
  }
  return null;
}

function countOccurrences(text: string, marker: string): number {
  return text.split(marker).length - 1;
}

export function stripServerGenerationTaskClaims(text: string): string {
  return text
    .split(/\r?\n/)
    .filter(
      (line) =>
        !SERVER_GENERATION_TASK_MARKER.test(line) &&
        !VERIFIED_ACTION_MARKER.test(line) &&
        !INTERNAL_TOOL_ERROR_LINE.test(line),
    )
    .join("\n")
    .replace(INTERNAL_SHAPE_ID, "该元素")
    .replace(INTERNAL_POSITION, "")
    .replace(INTERNAL_MOVE_POSITION, "$1完成")
    .trim();
}

export function containsInternalCanvasMetadata(text: string): boolean {
  return (
    /\bshape:[A-Za-z0-9_-]+\b/.test(text) ||
    hasMatch(INTERNAL_POSITION, text) ||
    hasMatch(INTERNAL_MOVE_POSITION, text) ||
    INTERNAL_TOOL_ERROR_LINE.test(text)
  );
}

function hasMatch(pattern: RegExp, text: string): boolean {
  pattern.lastIndex = 0;
  return pattern.test(text);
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

export function buildAgentProtocolCorrectionText(
  violation: AgentProtocolViolation,
  requiredToolName?: string,
): string {
  if (violation === "MALFORMED_MESSAGE_ENVELOPE") {
    return "[System correction: Your previous response opened a <message> envelope without closing it. Return the complete response again with every <message> closed, preserving any required tool call.]";
  }
  if (violation === "ACTION_CLAIM_WITHOUT_TOOL") {
    return "[System correction: Your previous response promised an action but called no tool. Call the appropriate tool now, or explain that you cannot perform the action. Do not merely repeat the promise.]";
  }
  if (violation === "COMPLETION_CLAIM_WITHOUT_TOOL") {
    return "[System correction: Your previous response claimed an action was completed, but no tool ran in this request. Call the appropriate tool now, or state clearly that no change was made.]";
  }
  if (violation === "TEXTUAL_TOOL_CALL") {
    return "[System correction: Your previous response wrote a tool call as plain text. Use the provider's actual tool interface now. Do not expose tool names, shape IDs, protocol tags, or arguments in conversational text.]";
  }
  if (violation === "REQUIRED_TOOL_MISSING") {
    const tool = requiredToolName ? ` "${requiredToolName}"` : "";
    const inputHints: Record<string, string> = {
      arrange_shapes:
        ' Use layout "free" and a positions array containing one {shapeId, x, y} object for every existing shape being arranged.',
      create_script:
        " Use string values for title and content; omit position unless it is a valid x/y object.",
      update_script:
        ' Use mode "append" and send only the new content when the user asked to preserve or append to existing text.',
    };
    const inputHint = requiredToolName ? (inputHints[requiredToolName] ?? "") : "";
    return `[System correction: The provider ignored the required tool choice. Return no prose-only answer. Call the required tool${tool} through the actual tool interface now.${inputHint}]`;
  }
  if (violation === "TOOL_USE_STOP_BUT_NO_TOOLS") {
    return "[System correction: Your previous response ended with tool_use but contained no valid tool call. Re-evaluate the original request and return either a valid tool call or a normal text response.]";
  }
  return "[System correction: Generation task IDs and statuses are server-owned. Your previous response claimed a task without calling a generation tool. Re-evaluate the original request. If generation is required, call the correct tool; otherwise answer normally. Never invent task IDs or statuses.]";
}
