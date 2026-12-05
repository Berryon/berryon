import { type AssetFolderLike, assetFolderDescendantIds } from "../../lib/asset-folder-tree";

export function createLibraryFolderMove({
  move,
  onMoved,
  onSettled,
  notify,
}: {
  move: (folderId: string, parentId: string) => Promise<AssetFolderLike>;
  onMoved: (folder: AssetFolderLike) => void;
  onSettled: () => void;
  notify: () => void;
}) {
  let folder: AssetFolderLike | null = null;
  let pending = false;
  let failed = false;
  let active = true;
  let mounted = true;
  let epoch = 0;
  const cancel = () => {
    ++epoch;
    folder = null;
    failed = false;
  };
  return {
    sync(enabled: boolean) {
      if (active && !enabled) cancel();
      active = enabled;
    },
    mount() {
      mounted = true;
    },
    dispose() {
      mounted = false;
      cancel();
    },
    snapshot: () => ({ folder, pending, failed }),
    begin(next: AssetFolderLike) {
      if (!mounted || !active || pending || folder) return false;
      folder = next;
      failed = false;
      notify();
      return true;
    },
    cancel() {
      cancel();
      if (mounted) notify();
    },
    async submit(parentId: string, folders: readonly AssetFolderLike[]) {
      if (!mounted || !active || pending || !folder) return false;
      if (!folders.some((item) => item.id === parentId)) return false;
      if (assetFolderDescendantIds(folders, folder.id).has(parentId)) return false;
      const target = folder;
      const token = ++epoch;
      pending = true;
      failed = false;
      notify();
      try {
        const updated = await move(target.id, parentId);
        if (!mounted || !active || token !== epoch) return false;
        if (updated.id !== target.id || updated.parentId !== parentId)
          throw new Error("Folder move was not confirmed");
        onMoved(updated);
        cancel();
        return true;
      } catch {
        if (mounted && active && token === epoch) failed = true;
        return false;
      } finally {
        pending = false;
        onSettled();
        if (mounted) notify();
      }
    },
  };
}
