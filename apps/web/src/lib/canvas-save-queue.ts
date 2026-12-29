/** One queue per mounted canvas; a completed older snapshot cannot clear newer edits. */
export function createCanvasSaveQueue() {
  let changeVersion = 0;
  let savedVersion = 0;
  let waiting = 0;
  let queue = Promise.resolve();
  return {
    markDirty() {
      changeVersion += 1;
    },
    clearDirty() {
      savedVersion = changeVersion;
    },
    isDirty: () => changeVersion !== savedVersion,
    needsAutoSave: () => changeVersion !== savedVersion && waiting === 0,
    save(persist: () => Promise<void>, dirtyOnly = false) {
      waiting += 1;
      const save = queue.then(async () => {
        waiting -= 1;
        if (dirtyOnly && changeVersion === savedVersion) return;
        const version = changeVersion;
        await persist();
        savedVersion = version;
      });
      // A failed request remains observable to its caller without poisoning subsequent saves.
      queue = save.catch(() => undefined);
      return save;
    },
  };
}

export async function saveBeforeCanvasDeparture(
  save: () => Promise<boolean>,
  isDirty: () => boolean,
  proceed: () => void,
  stay: () => void,
  isCurrent: () => boolean,
) {
  const saved = await save();
  if (!isCurrent()) return;
  if (saved && !isDirty()) proceed();
  else stay();
}
