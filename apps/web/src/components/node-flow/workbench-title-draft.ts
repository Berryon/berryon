export const WORKBENCH_TITLE_INPUT_LIMIT = 32;

export interface WorkbenchTitleSaveOutcome {
  sequence: number;
  value: string;
  saved: boolean;
  confirmedTitle: string;
}

export function createWorkbenchTitleDraft(initial: string) {
  let committed = initial;
  let value = initial;
  let editing = false;
  let composing = false;
  let pendingCommit = false;
  let rejected = false;
  let pendingValue: string | null = null;
  let lastOutcome = 0;
  return {
    read: () => ({
      value,
      editing,
      composing,
      dirty: editing && (composing || value !== committed),
      tooLong:
        editing &&
        value.length > WORKBENCH_TITLE_INPUT_LIMIT &&
        value !== committed &&
        value.trim() !== "" &&
        value.trim() !== committed,
      rejected,
    }),
    sync(next: string) {
      if (editing) return;
      committed = next;
      value = next;
    },
    begin(next: string) {
      if (editing) return;
      pendingValue = null;
      committed = next;
      value = next;
      editing = true;
      rejected = false;
    },
    edit(next: string) {
      value = next;
      rejected = false;
    },
    setComposing(next: boolean) {
      composing = next;
      const retry = !next && pendingCommit;
      if (!next) pendingCommit = false;
      return retry;
    },
    settle(outcome: WorkbenchTitleSaveOutcome) {
      if (outcome.sequence <= lastOutcome) return false;
      lastOutcome = outcome.sequence;
      if (pendingValue !== outcome.value || editing) return false;
      pendingValue = null;
      committed = outcome.confirmedTitle;
      value = outcome.saved ? outcome.confirmedTitle : outcome.value;
      editing = !outcome.saved;
      rejected = false;
      return true;
    },
    /** Escape discards the in-progress title and restores the last committed value. */
    cancel() {
      if (!editing) return false;
      pendingValue = null;
      value = committed;
      editing = false;
      composing = false;
      pendingCommit = false;
      rejected = false;
      return true;
    },
    commit(save: (value: string) => boolean, disabled: boolean) {
      if (!editing) return "closed";
      if (composing) {
        pendingCommit = true;
        return "composing";
      }
      const normalized = value.trim();
      // Preserve an untouched legacy title, including names longer than this UI's limit.
      if (value === committed || normalized === "" || normalized === committed) {
        pendingValue = null;
        value = committed;
        editing = false;
        rejected = false;
        return "unchanged";
      }
      if (value.length > WORKBENCH_TITLE_INPUT_LIMIT) return "tooLong";
      if (disabled || !save(normalized)) {
        rejected = true;
        return "rejected";
      }
      committed = normalized;
      pendingValue = normalized;
      value = normalized;
      editing = false;
      rejected = false;
      return "saved";
    },
  };
}
