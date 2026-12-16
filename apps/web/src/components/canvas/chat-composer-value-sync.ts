/**
 * The store owns composerDraft and the editor owns the caret. Mirror external retry, starter
 * and home generation drafts into TipTap and skip editor echoes to preserve the caret.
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
