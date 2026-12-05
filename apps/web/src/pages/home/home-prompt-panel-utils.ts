import type { AgentComposerSegment } from "@repo/shared";

export function getHomePromptText(content: AgentComposerSegment[]) {
  return content.flatMap((segment) => (segment.type === "text" ? [segment.content] : [])).join("");
}

export function shouldSubmitHomePrompt(
  event: {
    key: string;
    shiftKey: boolean;
    isComposing: boolean;
    keyCode?: number;
    repeat: boolean;
  },
  canCreate: boolean,
) {
  return (
    canCreate &&
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.isComposing &&
    event.keyCode !== 229 &&
    !event.repeat
  );
}
