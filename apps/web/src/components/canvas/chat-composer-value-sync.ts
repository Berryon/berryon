/**
 * Keeps the chat composer's tiptap editor in sync with the store-owned draft text.
 *
 * The store owns `composerDraft`; the editor owns the caret. Mirroring every store
 * write into the editor keeps external draft writes (retry hints, starter prompts,
 * home generation drafts) visible without echoing editor-originated updates back
 * into the editor and resetting the caret.
 */
export interface ComposerValueSyncInput {
  /** Draft text last mirrored into the editor; `null` until the first sync. */
  lastSyncedValue: string | null;
  /** Text currently serialized from the editor document. */
  editorText: string;
  /** Draft text the store wants the editor to show. */
  value: string;
}

export interface ComposerValueSyncPlan {
  lastSyncedValue: string | null;
  applyValue: boolean;
}

export function planComposerValueSync(input: ComposerValueSyncInput): ComposerValueSyncPlan {
  if (input.lastSyncedValue === input.value) {
    return { lastSyncedValue: input.lastSyncedValue, applyValue: false };
  }
  // A value the editor has not seen yet always wins, even when the editor never
  // reported an update: dropping it makes external writes look like a dead button.
  return {
    lastSyncedValue: input.value,
    applyValue: input.editorText !== input.value,
  };
}
