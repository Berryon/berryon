import { type AssetFolderLike, assetFolderDescendantIds } from "../../lib/asset-folder-tree";
import type { LibraryFolderDownload } from "./library-folder-download";
import {
  createLibraryFolderReceiptStore,
  type LibraryFolderReceipt,
} from "./library-folder-receipts";

export type LibraryFolderAction = "copy" | "download" | "delete";
export interface LibraryFolderActionState {
  id: string;
  action: LibraryFolderAction;
  folder: AssetFolderLike;
  pending: boolean;
  uncertain: boolean;
  message: string | null;
}
interface FolderActionScope {
  ownerId: string;
  scopeKey: string;
  disabled: boolean;
}

export function createLibraryFolderActions(dependencies: {
  copy: (input: {
    folderId: string;
    parentId: string;
    copyId: string;
  }) => Promise<{ folder: AssetFolderLike }>;
  remove: (input: { folderId: string }) => Promise<{ deleted: boolean }>;
  download: (folder: AssetFolderLike, signal: AbortSignal) => Promise<LibraryFolderDownload | null>;
  onDownload: (file: LibraryFolderDownload) => void;
  onCopied: (folderId: string, parentId: string) => void;
  onSettled: (ownerId: string) => void;
  notify: () => void;
  receipts?: ReturnType<typeof createLibraryFolderReceiptStore>;
}) {
  const receipts = dependencies.receipts ?? createLibraryFolderReceiptStore();
  let scope: FolderActionScope | null = null;
  let state: LibraryFolderActionState | null = null;
  let receipt: LibraryFolderReceipt | null = null;
  let mounted = true;
  let epoch = 0;
  let inFlight = 0;
  let downloadAbort: AbortController | null = null;
  const reset = () => {
    ++epoch;
    downloadAbort?.abort();
    downloadAbort = null;
    state = null;
  };
  const valid = (id: string, version: number) =>
    mounted && !!scope && !scope.disabled && epoch === version && state?.id === id;
  return {
    sync(next: FolderActionScope) {
      if (
        !scope ||
        scope.ownerId !== next.ownerId ||
        scope.scopeKey !== next.scopeKey ||
        scope.disabled !== next.disabled
      ) {
        reset();
        receipt = receipts.read(next.ownerId);
      }
      scope = { ...next };
    },
    mount() {
      mounted = true;
    },
    dispose() {
      mounted = false;
      reset();
    },
    snapshot: () => ({ state, receipt, busy: state !== null || inFlight > 0 }),
    begin(action: LibraryFolderAction, folder: AssetFolderLike) {
      if (!mounted || !scope || scope.disabled || state || inFlight) return false;
      receipt = receipts.read(scope.ownerId);
      if (receipt && action !== "download") {
        dependencies.notify();
        return false;
      }
      state = {
        id: crypto.randomUUID(),
        action,
        folder: { ...folder },
        pending: false,
        uncertain: false,
        message: null,
      };
      dependencies.notify();
      return true;
    },
    resume() {
      if (!mounted || !scope || scope.disabled || state || inFlight) return false;
      receipt = receipts.read(scope.ownerId);
      if (!receipt) return false;
      state = {
        id: receipt.id,
        action: receipt.action,
        folder: receipt.folder,
        pending: false,
        uncertain: true,
        message: "library.folderOperations.recovered",
      };
      dependencies.notify();
      return true;
    },
    cancel() {
      if (state?.pending && state.action !== "download") return false;
      reset();
      dependencies.notify();
      return true;
    },
    async submit(parentId?: string, folders: readonly AssetFolderLike[] = []) {
      const current = state;
      const version = epoch;
      const ownerId = scope?.ownerId;
      if (!current || !ownerId || current.pending || inFlight || !valid(current.id, version))
        return;
      let attempt: LibraryFolderReceipt | null = null;
      if (current.action !== "download") {
        attempt = receipt;
        if (attempt && (attempt.id !== current.id || attempt.action !== current.action)) return;
        if (current.action === "copy") {
          if (attempt?.action === "copy") {
            if (parentId !== undefined && parentId !== attempt.parentId) {
              state = { ...current, message: "library.folderOperations.fixedTarget" };
              dependencies.notify();
              return;
            }
          } else {
            if (
              !parentId ||
              !folders.some((folder) => folder.id === parentId) ||
              assetFolderDescendantIds(folders, current.folder.id).has(parentId)
            )
              return;
            attempt = {
              version: 1,
              id: current.id,
              ownerId,
              action: "copy",
              folder: { id: current.folder.id, name: current.folder.name },
              parentId,
            };
          }
        } else {
          attempt ??= {
            version: 1,
            id: current.id,
            ownerId,
            action: "delete",
            folder: { id: current.folder.id, name: current.folder.name },
          };
        }
        if (!attempt || !receipts.write(attempt)) {
          state = { ...current, message: "library.folderOperations.storageRequired" };
          dependencies.notify();
          return;
        }
        receipt = attempt;
      }
      state = { ...current, pending: true, message: null };
      ++inFlight;
      dependencies.notify();
      try {
        if (current.action === "download") {
          const abort = new AbortController();
          downloadAbort = abort;
          const file = await dependencies.download(current.folder, abort.signal);
          if (!valid(current.id, version)) return;
          if (!file) {
            state = { ...current, pending: false, message: "library.folderOperations.empty" };
            return;
          }
          dependencies.onDownload(file);
        } else if (attempt) {
          let copiedFolderId: string | null = null;
          if (attempt.action === "copy") {
            const result = await dependencies.copy({
              folderId: attempt.folder.id,
              parentId: attempt.parentId,
              copyId: attempt.id,
            });
            copiedFolderId = result.folder.id;
          } else {
            const result = await dependencies.remove({ folderId: attempt.folder.id });
            if (!result.deleted) throw new Error("Tree deletion was not confirmed");
          }
          const cleared = receipts.clear(attempt);
          if (scope?.ownerId === ownerId)
            receipt = receipts.read(ownerId) ?? (cleared ? null : attempt);
          if (!valid(current.id, version)) return;
          if (!cleared) {
            state = {
              ...current,
              pending: false,
              uncertain: true,
              message: "library.folderOperations.receiptClearFailed",
            };
            return;
          }
          if (copiedFolderId && attempt.action === "copy")
            dependencies.onCopied(copiedFolderId, attempt.parentId);
        }
        if (valid(current.id, version)) reset();
      } catch (error) {
        if (current.action === "download") {
          if (valid(current.id, version))
            state = {
              ...current,
              pending: false,
              message: "library.folderOperations.downloadFailed",
            };
          return;
        }
        const status =
          error && typeof error === "object" && "status" in error ? error.status : null;
        const code = error && typeof error === "object" && "code" in error ? error.code : null;
        const copyResultDeleted = current.action === "copy" && code === "COPY_RESULT_DELETED";
        const rejected =
          typeof status === "number" &&
          status >= 400 &&
          status < 500 &&
          status !== 408 &&
          status !== 409;
        let cleared = false;
        if (attempt && (copyResultDeleted || (rejected && !current.uncertain)))
          cleared = receipts.clear(attempt);
        if (scope?.ownerId === ownerId)
          receipt = receipts.read(ownerId) ?? (cleared ? null : attempt);
        if (!valid(current.id, version)) return;
        if (copyResultDeleted) {
          state = {
            ...current,
            pending: false,
            uncertain: !cleared,
            message: cleared
              ? "library.folderOperations.copyResultDeleted"
              : "library.folderOperations.receiptClearFailed",
          };
          return;
        }
        state = {
          ...current,
          pending: false,
          uncertain: !!receipt,
          message: receipt
            ? "library.folderOperations.resultUnknown"
            : "library.folderOperations.failed",
        };
      } finally {
        --inFlight;
        if (current.action !== "download") dependencies.onSettled(ownerId);
        if (mounted) dependencies.notify();
      }
    },
  };
}
