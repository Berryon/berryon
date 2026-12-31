export interface AssetUploadItem {
  file: File;
  accept?: string;
}

export interface AssetUploadProgress {
  completed: number;
  total: number;
  fraction: number;
  fileName: string;
  processing: boolean;
}

export interface AssetUploadBatch {
  readonly scopeKey: string | undefined;
  readonly items: AssetUploadItem[];
  readonly controller: AbortController;
  completed: number;
  sent: number;
  cancelled: boolean;
}

function progressOf({ items, completed, sent }: AssetUploadBatch): AssetUploadProgress {
  const total = items.reduce((sum, { file }) => sum + file.size, 0);
  const done = items.slice(0, completed).reduce((sum, { file }) => sum + file.size, 0);
  const current = items[completed];
  return {
    completed,
    total: items.length,
    fraction: total ? (done + (current?.file.size ?? 0) * sent) / total : completed / items.length,
    fileName: (current ?? items[items.length - 1])?.file.name ?? "",
    processing: sent === 1,
  };
}

const percent = ({ fraction }: AssetUploadProgress) => Math.floor(fraction * 100);

/** A scope change invalidates a batch permanently, even when the old scope returns. */
export function createAssetUploadGuard() {
  let scopeKey: string | null | undefined;
  let mounted = true;
  let active: AssetUploadBatch | null = null;
  const isCurrent = (batch: AssetUploadBatch) => mounted && active === batch;
  const accepts = (scope: string | null | undefined) =>
    mounted && scope !== null && scope === scopeKey;
  const drop = () => {
    const batch = active;
    active = null;
    batch?.controller.abort();
  };
  return {
    sync(next: string | null | undefined) {
      if (next !== scopeKey) drop();
      scopeKey = next;
    },
    mount() {
      mounted = true;
    },
    unmount() {
      mounted = false;
      drop();
    },
    start(scope: string | null | undefined, items: AssetUploadItem[]) {
      if (!accepts(scope) || scope === null || active || items.length === 0) return null;
      active = {
        scopeKey: scope,
        items: [...items],
        controller: new AbortController(),
        completed: 0,
        sent: 0,
        cancelled: false,
      };
      return active;
    },
    append(scope: string | null | undefined, items: AssetUploadItem[]) {
      if (!accepts(scope) || !active) return null;
      active.items.push(...items);
      return active;
    },
    isCurrent,
    progress: progressOf,
    send(batch: AssetUploadBatch, share: number) {
      if (!isCurrent(batch)) return null;
      const before = progressOf(batch);
      batch.sent = share === 0 ? 0 : Math.min(1, Math.max(batch.sent, share));
      const after = progressOf(batch);
      return percent(after) !== percent(before) || after.processing !== before.processing
        ? after
        : null;
    },
    complete(batch: AssetUploadBatch) {
      if (!isCurrent(batch)) return null;
      batch.completed += 1;
      batch.sent = 0;
      return progressOf(batch);
    },
    finish(batch: AssetUploadBatch) {
      if (isCurrent(batch)) active = null;
    },
    cancel() {
      if (active) active.cancelled = true;
      drop();
    },
    canStart(scope: string | null | undefined, queue = false) {
      return accepts(scope) && (queue || active === null);
    },
  };
}
