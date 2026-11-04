interface AssetPickerSession {
  ownerId: string;
  selectionKey: string;
}

/** A completed upload may select only once, in the picker session that started it. */
export function createAssetPickerSelection() {
  let current: AssetPickerSession | null = null;
  let disabled = false;
  return {
    sync(input: {
      open: boolean;
      ownerId: string | null;
      selectionKey: string;
      disabled: boolean;
    }) {
      disabled = input.disabled;
      if (!input.open || !input.ownerId) current = null;
      else if (current?.ownerId !== input.ownerId || current.selectionKey !== input.selectionKey) {
        current = { ownerId: input.ownerId, selectionKey: input.selectionKey };
      }
      return current;
    },
    close() {
      current = null;
    },
    claim(session: AssetPickerSession | null) {
      if (!session || session !== current || disabled) return false;
      current = null;
      return true;
    },
  };
}
