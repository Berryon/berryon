import type { AgentContextInput, AgentMessageSegment } from "@repo/shared";
import type { AgentTextMessage } from "../../lib/agent-model/types";
import { stripServerGenerationTaskClaims } from "./protocol-guard";

const MAX_RECENT_HISTORY_MESSAGES = 20;
const MAX_RECENT_HISTORY_CHARS = 24_000;

export interface AgentChatHistoryMessage {
  role: "user" | "assistant";
  content: string | AgentMessageSegment[];
}

export function buildMessages(
  chatHistory: AgentChatHistoryMessage[],
  currentMessage: string,
  canvasContext: AgentContextInput,
): AgentTextMessage[] {
  const messages: AgentTextMessage[] = [];

  const formattedHistory = chatHistory.slice(-MAX_RECENT_HISTORY_MESSAGES).flatMap((message) => {
    const content = formatHistoryMessageContent(message.role, message.content);
    return content.trim() ? [{ role: message.role, content }] : [];
  });
  let historyChars = 0;
  for (const message of formattedHistory.reverse()) {
    const remainingChars = MAX_RECENT_HISTORY_CHARS - historyChars;
    if (remainingChars <= 0) break;
    if (message.content.length > remainingChars) {
      if (messages.length === 0) {
        messages.push({ ...message, content: message.content.slice(0, remainingChars) });
      }
      break;
    }
    messages.push(message);
    historyChars += message.content.length;
  }
  messages.reverse();

  const contextNote =
    canvasContext.shapes.length > 0
      ? `\n\n[Canvas: ${canvasContext.shapes.length} shapes on canvas]`
      : "\n\n[Canvas: empty]";
  const selectionNote = formatSelectedShapes(canvasContext);

  messages.push({
    role: "user",
    content: currentMessage + contextNote + selectionNote,
  });
  return messages;
}

function formatHistoryMessageContent(
  role: AgentChatHistoryMessage["role"],
  content: AgentChatHistoryMessage["content"],
): string {
  if (typeof content === "string") {
    return role === "assistant" ? stripServerGenerationTaskClaims(content) : content;
  }

  return content
    .map((segment) => {
      if (segment.type === "text") {
        return role === "assistant"
          ? stripServerGenerationTaskClaims(segment.content)
          : segment.content;
      }
      if (role === "user" && segment.type === "references") {
        return formatReferencesHistorySegment(segment);
      }
      return "";
    })
    .filter((text) => text.trim().length > 0)
    .join("\n");
}

function formatReferencesHistorySegment(
  segment: Extract<AgentMessageSegment, { type: "references" }>,
): string {
  const items = segment.items.map((item) => {
    const parts = [
      item.label || item.id,
      `source=${item.source}`,
      item.mediaType ? `mediaType=${item.mediaType}` : "",
      item.shapeId ? `shapeId=${item.shapeId}` : "",
      item.url ? `url=${item.url}` : "",
    ].filter(Boolean);
    return `- ${parts.join(" ")}`;
  });
  return `[User references]\n${items.join("\n")}`;
}

function formatSelectedShapes(canvasContext: AgentContextInput): string {
  if (canvasContext.selectedShapeIds.length === 0) return "";

  const selectedSet = new Set(canvasContext.selectedShapeIds);
  const details: string[] = [];
  for (const shape of canvasContext.shapes) {
    if (!selectedSet.has(shape.id)) continue;

    let description = `${shape.id} (${shape.type}, ${shape.w}x${shape.h}`;
    if (shape.props) {
      const properties = Object.entries(shape.props)
        .map(([key, value]) => `${key}: ${typeof value === "string" ? `"${value}"` : value}`)
        .join(", ");
      if (properties) description += `, ${properties}`;
    }
    description += ")";
    details.push(description);
  }

  return details.length > 0 ? `\n[Selected: ${details.join(", ")}]` : "";
}
