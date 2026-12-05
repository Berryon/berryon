interface LibraryFolder {
  id: string;
  name: string;
}

export function isLibraryOwnerQuery(key: readonly unknown[], ownerId: string) {
  const [family, surface, owner] = key;
  if (family !== "assets" && family !== "asset-folders") return false;
  if (surface === "node-flow-mentions" && family === "assets")
    return !!owner && typeof owner === "object" && "userId" in owner && owner.userId === ownerId;
  return (
    typeof surface === "string" &&
    [
      "node-flow-library",
      "node-flow-mentions",
      "node-flow-save",
      "node-flow-picker",
      "node-flow-mention-recent-search",
    ].includes(surface) &&
    owner === ownerId
  );
}

export function createLibraryFolderRename({
  rename,
  onRenamed,
  notify,
}: {
  rename: (folderId: string, name: string) => Promise<LibraryFolder>;
  onRenamed: (folder: LibraryFolder) => void;
  notify: () => void;
}) {
  let folder: LibraryFolder | null = null;
  let name = "";
  let pending = false;
  let failed = false;
  let active = true;
  let mounted = true;
  let epoch = 0;
  const cancel = () => {
    ++epoch;
    folder = null;
    name = "";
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
    snapshot: () => ({ folder, name, pending, failed }),
    begin(next: LibraryFolder) {
      if (!active || !mounted || pending || folder || next.id === "unfiled") return false;
      folder = { ...next };
      name = next.name;
      failed = false;
      notify();
      return true;
    },
    change(value: string) {
      if (!pending && folder) {
        name = value;
        failed = false;
        notify();
      }
    },
    cancel() {
      cancel();
      if (mounted) notify();
    },
    async submit() {
      if (!active || !mounted || !folder || pending) return false;
      const value = name.trim();
      if (!value || value.length > 100) return false;
      if (value === folder.name) {
        cancel();
        notify();
        return true;
      }
      const target = folder;
      const token = ++epoch;
      pending = true;
      failed = false;
      notify();
      try {
        const updated = await rename(target.id, value);
        if (!mounted || !active || token !== epoch) return false;
        if (updated.id !== target.id) throw new Error("Folder identity changed");
        onRenamed(updated);
        cancel();
        return true;
      } catch {
        if (mounted && active && token === epoch) failed = true;
        return false;
      } finally {
        pending = false;
        if (mounted) notify();
      }
    },
  };
}
