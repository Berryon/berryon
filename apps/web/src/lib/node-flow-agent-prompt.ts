import type { NodeFlowNode, NodeFlowPromptPart } from "@repo/shared";

const REFERENCE_MARKER = /\[\[(\d+)\]\]/g;

type PromptDraft = Pick<NodeFlowNode["draft"], "prompt" | "promptParts">;

function referenceParts(draft: PromptDraft) {
  return (draft.promptParts ?? []).filter((part) => part.type !== "text");
}

export function encodeFlowAgentPrompt(draft: PromptDraft): string {
  if (referenceParts(draft).length === 0) return draft.prompt;
  let marker = 0;
  return (draft.promptParts ?? [])
    .map((part) => {
      if (part.type === "text") return part.text;
      marker += 1;
      return `[[${marker}]]`;
    })
    .join("");
}

export function decodeFlowAgentPrompt(
  prompt: string,
  draft: PromptDraft,
): NodeFlowPromptPart[] | undefined | null {
  const references = referenceParts(draft);
  if (references.length === 0) return undefined;
  const parts: NodeFlowPromptPart[] = [];
  const used = new Set<number>();
  let offset = 0;
  for (const match of prompt.matchAll(REFERENCE_MARKER)) {
    const number = Number(match[1]);
    const reference = references[number - 1];
    if (!reference || used.has(number)) return null;
    used.add(number);
    if (match.index > offset) parts.push({ type: "text", text: prompt.slice(offset, match.index) });
    parts.push(reference);
    offset = match.index + match[0].length;
  }
  if (used.size !== references.length) return null;
  if (offset < prompt.length) parts.push({ type: "text", text: prompt.slice(offset) });
  return parts;
}
