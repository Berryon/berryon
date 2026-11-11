import type { JSONContent } from "@tiptap/core";

export type ComposerSubmitIntent = "queue" | "steer";

export function getComposerSubmitIntent(
  event: {
    key: string;
    shiftKey: boolean;
    metaKey: boolean;
    ctrlKey: boolean;
    isComposing: boolean;
    keyCode: number;
    repeat: boolean;
  },
  suggestionOpen: boolean,
): ComposerSubmitIntent | "ignore" | null {
  if (
    suggestionOpen ||
    event.key !== "Enter" ||
    event.shiftKey ||
    event.isComposing ||
    event.keyCode === 229
  )
    return null;
  if (event.repeat) return "ignore";
  return event.metaKey || event.ctrlKey ? "steer" : "queue";
}

export function getImmutableComposerNodes(document: JSONContent): JSONContent[] {
  if (document.type === "composerReference" || document.type === "composerSkill") {
    return [document];
  }
  return (document.content ?? []).flatMap(getImmutableComposerNodes);
}

export function canClearCapturedDraft(
  capturedRevision: number,
  currentRevision: number,
  capturedProject: string,
  currentProject: string | null,
) {
  return capturedRevision === currentRevision && capturedProject === currentProject;
}
