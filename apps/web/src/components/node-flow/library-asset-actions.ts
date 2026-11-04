import type { NodeFlowLibraryAsset } from "./library-types";

export type NodeFlowLibraryAssetAction = "rename" | "move" | "duplicate" | "download" | "delete";
export interface LibraryAssetActionState {
  id: string;
  action: NodeFlowLibraryAssetAction;
  asset: NodeFlowLibraryAsset;
  pending: boolean;
  message: string | null;
  uncertain: boolean;
}
export interface LibraryAssetActionInput {
  title?: string;
  folderId?: string | null;
}
export interface LibraryAssetActionScope {
  ownerId: string;
  scopeKey: string;
  disabled: boolean;
}
export type LibraryAssetActionChange = { folderId?: string | null };

export function createLibraryAssetActions(dependencies: {
  update: (input: {
    assetId: string;
    title?: string;
    folderId?: string | null;
  }) => Promise<unknown>;
  copy: (input: { assetId: string; folderId: string | null; copyId: string }) => Promise<unknown>;
  remove: (input: { assetIds: string[] }) => Promise<unknown>;
  download: (asset: NodeFlowLibraryAsset) => Promise<{ success: boolean }>;
  onChanged: (change?: LibraryAssetActionChange) => void;
  refreshStorage: () => void;
  onDownloaded: () => void;
  notify: () => void;
}) {
  let scope: LibraryAssetActionScope | null = null;
  let epoch = 0;
  let mounted = true;
  let state: LibraryAssetActionState | null = null;
  let copyAttempt: { copyId: string; folderId: string | null } | null = null;
  const valid = (id: string, version: number) =>
    mounted && !!scope?.ownerId && !scope.disabled && epoch === version && state?.id === id;
  const reset = () => {
    epoch += 1;
    state = null;
    copyAttempt = null;
  };
  return {
    sync(next: LibraryAssetActionScope) {
      if (
        !scope ||
        next.ownerId !== scope.ownerId ||
        next.scopeKey !== scope.scopeKey ||
        next.disabled !== scope.disabled
      )
        reset();
      scope = { ...next };
    },
    mount() {
      mounted = true;
    },
    dispose() {
      mounted = false;
      reset();
    },
    snapshot: () => state,
    begin(action: NodeFlowLibraryAssetAction, asset: NodeFlowLibraryAsset) {
      if (!mounted || !scope?.ownerId || scope.disabled || state) return false;
      state = {
        id: crypto.randomUUID(),
        action,
        asset: { ...asset },
        pending: false,
        message: null,
        uncertain: false,
      };
      copyAttempt = null;
      dependencies.notify();
      return true;
    },
    cancel() {
      if (state?.pending) return;
      reset();
      dependencies.notify();
    },
    async submit(input: LibraryAssetActionInput = {}) {
      const current = state;
      const version = epoch;
      if (!current || current.pending || !valid(current.id, version)) return;
      const title = input.title?.trim();
      if (current.action === "rename") {
        if (!title || title.length > 255) {
          state = { ...current, message: "library.actions.renameInvalid" };
          dependencies.notify();
          return;
        }
        if (!current.uncertain && title === current.asset.title) {
          reset();
          dependencies.notify();
          return;
        }
      }
      if (
        (current.action === "move" || current.action === "duplicate") &&
        input.folderId === undefined
      )
        return;
      if (current.action === "duplicate") {
        if (copyAttempt && copyAttempt.folderId !== input.folderId) {
          state = { ...current, message: "library.actions.copyRetrySameFolder" };
          dependencies.notify();
          return;
        }
        copyAttempt ??= { copyId: crypto.randomUUID(), folderId: input.folderId ?? null };
      }
      state = { ...current, pending: true, message: null };
      dependencies.notify();
      try {
        switch (current.action) {
          case "rename":
            await dependencies.update({ assetId: current.asset.id, title });
            break;
          case "move":
            await dependencies.update({ assetId: current.asset.id, folderId: input.folderId });
            break;
          case "duplicate":
            await dependencies.copy({ assetId: current.asset.id, ...copyAttempt! });
            break;
          case "delete":
            await dependencies.remove({ assetIds: [current.asset.id] });
            break;
          case "download": {
            const result = await dependencies.download(current.asset);
            if (!result.success) throw new Error("download-failed");
            break;
          }
        }
      } catch (error) {
        if (!valid(current.id, version)) return;
        const details =
          error && typeof error === "object" ? (error as { status?: unknown; code?: unknown }) : {};
        const rejected =
          typeof details.status === "number" &&
          details.status >= 400 &&
          details.status < 500 &&
          ![408, 409].includes(details.status);
        const uncertain = current.action !== "download" && (current.uncertain || !rejected);
        let message = "library.actions.failed";
        if (current.action === "download") message = "library.actions.downloadFailed";
        else if (details.code === "INSUFFICIENT_STORAGE") message = "library.storageFull";
        else if (uncertain) message = "library.actions.resultUnknown";
        if (rejected && !current.uncertain) copyAttempt = null;
        state = { ...current, pending: false, uncertain, message };
        if (uncertain) {
          dependencies.onChanged();
          if (current.action === "duplicate" || current.action === "delete")
            dependencies.refreshStorage();
        }
        dependencies.notify();
        return;
      }
      if (!valid(current.id, version)) return;
      if (current.action === "download") dependencies.onDownloaded();
      else {
        const changed = current.action === "move" || current.action === "duplicate";
        dependencies.onChanged(changed ? { folderId: input.folderId } : undefined);
        if (current.action === "duplicate" || current.action === "delete")
          dependencies.refreshStorage();
      }
      reset();
      dependencies.notify();
    },
  };
}
