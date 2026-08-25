const GENERATION_TOOL_NAMES = new Set(["generate_image", "generate_video", "create_character"]);
const SERVER_GENERATION_TASK_MARKER = /\[Generation task\b[^\]\r\n]*\]/i;
const STREAMED_MARKER_PREFIXES = ["[generation task ", "[generation task]"];

export type AgentProtocolViolation =
  | "SERVER_TASK_MARKER_WITHOUT_TOOL"
  | "TOOL_USE_STOP_BUT_NO_TOOLS";

export function detectAgentProtocolViolation(input: {
  rawText: string;
  stopReason: string;
  toolNames: string[];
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
  return "[System correction: Generation task IDs and statuses are server-owned. Your previous response claimed a task without calling a generation tool. Re-evaluate the original request. If generation is required, call the correct tool; otherwise answer normally. Never invent task IDs or statuses.]";
}
