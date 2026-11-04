import { NODE_FLOW_TEXT_LIMIT } from "./text-document";

export function createNodeFlowTextDraft(initial: string) {
  let text = initial;
  let accepted = initial;
  let composing = false;
  const read = () => ({
    text,
    dirty: text !== accepted,
    composing,
    tooLong: text.length > NODE_FLOW_TEXT_LIMIT,
  });
  return {
    read,
    edit(next: string) {
      text = next;
    },
    setComposing(next: boolean) {
      composing = next;
    },
    commit(save: (text: string) => boolean, disabled: boolean) {
      if (composing) return "composing";
      if (text.length > NODE_FLOW_TEXT_LIMIT) return "tooLong";
      if (text === accepted) return "clean";
      if (disabled || !save(text)) return "rejected";
      accepted = text;
      return "saved";
    },
  };
}
