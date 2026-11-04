export interface AssetUploadBatch {
  readonly scopeKey: string | undefined;
  readonly total: number;
  completed: number;
}

/** A scope change invalidates a batch permanently, even when the old scope returns. */
export function createAssetUploadGuard() {
  let scopeKey: string | null | undefined;
  let mounted = true;
  let active: AssetUploadBatch | null = null;
  const isCurrent = (batch: AssetUploadBatch) => mounted && active === batch;
  return {
    sync(next: string | null | undefined) {
      if (next !== scopeKey) active = null;
      scopeKey = next;
    },
    mount() {
      mounted = true;
    },
    unmount() {
      mounted = false;
      active = null;
    },
    start(scope: string | null | undefined, total: number) {
      if (!mounted || scope === null || scope !== scopeKey || active || total === 0) return null;
      active = { scopeKey: scope, total, completed: 0 };
      return active;
    },
    isCurrent,
    complete(batch: AssetUploadBatch) {
      if (!isCurrent(batch)) return null;
      batch.completed += 1;
      return { completed: batch.completed, total: batch.total };
    },
    finish(batch: AssetUploadBatch) {
      if (isCurrent(batch)) active = null;
    },
    canStart(scope: string | null | undefined) {
      return mounted && scope !== null && scope === scopeKey && active === null;
    },
  };
}
