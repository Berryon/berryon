import type { SaveFromCanvas } from "@repo/shared";

export interface NodeFlowSaveAssetItem {
  mediaId: string;
  type: "image" | "video";
  title: string;
  url: string;
}

/** Keep confirmed copies across retries; closing stops subsequent requests. */
export function createNodeFlowAssetSaveBatch(items: readonly NodeFlowSaveAssetItem[]) {
  const sources = [...new Map(items.map((item) => [item.mediaId, { ...item }])).values()];
  const saved = new Map<string, string>();
  let savedFolderId: string | null | undefined;
  let active = true;
  let pending = false;
  return {
    stop() {
      active = false;
    },
    async save(folderId: string | null, save: (input: SaveFromCanvas) => Promise<{ id: string }>) {
      if (!active || pending) return null;
      if (saved.size && savedFolderId !== folderId) return { status: "folder-mismatch" as const };
      pending = true;
      try {
        for (const item of sources) {
          if (!active) return { status: "stopped" as const };
          if (saved.has(item.mediaId)) continue;
          const asset = await save({
            aiImageId: item.mediaId,
            ...(item.title.trim() && { title: item.title.trim() }),
            folderId,
          });
          saved.set(item.mediaId, asset.id);
          savedFolderId = folderId;
        }
        return { status: active ? ("saved" as const) : ("stopped" as const) };
      } catch {
        return { status: active ? ("failed" as const) : ("stopped" as const) };
      } finally {
        pending = false;
      }
    },
    get completed() {
      return [...saved].map(([mediaId, assetId]) => ({ mediaId, assetId }));
    },
    get size() {
      return sources.length;
    },
  };
}
