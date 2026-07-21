import type { AgentContextInput, AgentMessageSegment } from "@repo/shared";
import type { AgentTextMessage } from "../../lib/agent-model/types";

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

  for (const message of chatHistory.slice(-20)) {
    const textContent = formatHistoryMessageContent(message.content);
    if (!textContent.trim()) continue;
    messages.push({ role: message.role, content: textContent });
  }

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

function formatHistoryMessageContent(content: AgentChatHistoryMessage["content"]): string {
  if (typeof content === "string") return content;

  return content
    .map((segment) => {
      if (segment.type === "text") return segment.content;
      if (segment.type === "generation_task") return formatGenerationTaskHistorySegment(segment);
      if (segment.type === "references") return formatReferencesHistorySegment(segment);
      return "";
    })
    .filter((text) => text.trim().length > 0)
    .join("\n");
}

function formatGenerationTaskHistorySegment(
  segment: Extract<AgentMessageSegment, { type: "generation_task" }>,
): string {
  const parts = [
    `[Generation task ${segment.taskId}]`,
    `${segment.mediaType}`,
    `status=${segment.status}`,
    segment.aspectRatio ? `aspectRatio=${segment.aspectRatio}` : "",
    segment.results ? `results=${segment.results.length}` : "",
    segment.prompt ? `prompt="${truncateInlineText(segment.prompt, 360)}"` : "",
  ].filter(Boolean);

  const sizes = (segment.results ?? [])
    .map((result) =>
      typeof result.width === "number" && typeof result.height === "number"
        ? `${result.width}x${result.height}`
        : "",
    )
    .filter(Boolean);
  if (sizes.length > 0) parts.push(`resultSizes=${Array.from(new Set(sizes)).join(",")}`);
  return parts.join(" ");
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

function truncateInlineText(text: string, maxLength: number): string {
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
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
