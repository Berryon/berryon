export function createLibraryUploadArchive({
  update,
  onArchived,
  notify,
}: {
  update: (assetId: string, folderId: string) => Promise<unknown>;
  onArchived: (folderId: string | null) => void;
  notify: () => void;
}) {
  let enabled = true;
  let disposed = false;
  let epoch = 0;
  const failed = new Map<string, { folderId: string; title: string }>();
  const pending = new Set<string>();
  const current = (token: number) => enabled && !disposed && epoch === token;
  const archive = async (assetId: string, folderId: string | null, title: string) => {
    if (!enabled || disposed || pending.has(assetId)) return false;
    const token = epoch;
    pending.add(assetId);
    notify();
    try {
      if (folderId !== null) await update(assetId, folderId);
      if (!current(token)) return false;
      failed.delete(assetId);
      onArchived(folderId);
      return true;
    } catch {
      if (current(token) && folderId !== null) failed.set(assetId, { folderId, title });
      return false;
    } finally {
      pending.delete(assetId);
      if (!disposed) notify();
    }
  };
  return {
    archive,
    retry: (assetId: string) => {
      const item = failed.get(assetId);
      return item ? archive(assetId, item.folderId, item.title) : Promise.resolve(false);
    },
    sync(active: boolean) {
      if (enabled && !active) ++epoch;
      enabled = active;
    },
    mount() {
      disposed = false;
    },
    dispose() {
      disposed = true;
      ++epoch;
      failed.clear();
    },
    snapshot: () =>
      [...failed].map(([assetId, item]) => ({
        assetId,
        ...item,
        pending: pending.has(assetId),
      })),
  };
}
