export const NODE_FLOW_TITLE_LIMIT = 200;
type BlurResult = "clean" | "empty" | "saved" | "rejected" | "tooLong" | "composing";

export function createNodeFlowTitleDraft(initial: string) {
  let value = initial;
  let accepted = initial;
  let composing = false;
  let pendingBlur = false;
  let attempted: BlurResult | null = null;
  let rejected = false;
  return {
    read: () => ({
      value,
      dirty: composing || value !== accepted,
      composing,
      tooLong: value.length > NODE_FLOW_TITLE_LIMIT,
      rejected,
    }),
    focus() {
      attempted = null;
    },
    edit(next: string) {
      value = next;
      attempted = null;
      rejected = false;
    },
    sync(next: string) {
      if (composing) return;
      if (next === accepted) return;
      if (value === accepted) value = next;
      if (value === next) {
        accepted = next;
        rejected = false;
        attempted = null;
      }
    },
    setComposing(next: boolean) {
      composing = next;
      const retryBlur = !next && pendingBlur;
      if (!next) pendingBlur = false;
      return retryBlur;
    },
    /** Escape discards the in-progress title; a later blur becomes a no-op clean result. */
    cancel() {
      value = accepted;
      composing = false;
      pendingBlur = false;
      attempted = "clean";
      rejected = false;
    },
    blur(save: (value: string) => boolean, disabled: boolean): BlurResult {
      if (composing) {
        pendingBlur = true;
        return "composing";
      }
      if (attempted) return attempted;
      if (value === "") {
        value = accepted;
        rejected = false;
        attempted = "empty";
      } else if (value === accepted) attempted = "clean";
      else if (value.length > NODE_FLOW_TITLE_LIMIT) attempted = "tooLong";
      else if (disabled || !save(value)) {
        rejected = true;
        attempted = "rejected";
      } else {
        accepted = value;
        rejected = false;
        attempted = "saved";
      }
      return attempted;
    },
  };
}
