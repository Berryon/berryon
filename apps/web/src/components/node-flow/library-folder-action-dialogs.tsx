import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { AssetFolderLike } from "@/lib/asset-folder-tree";
import { NodeFlowLibraryUploadFolderDialog } from "./library-upload-folder-dialog";
import type { LibraryFolderActions } from "./use-library-folder-actions";
import { nodeFlowWheelGuard } from "./wheel-guard";

export function LibraryFolderActionDialogs({
  actions,
  folders,
  loading,
  failed,
  disabled,
  onRetryFolders,
  onCreateFolder,
}: {
  actions: LibraryFolderActions;
  folders: readonly AssetFolderLike[];
  loading: boolean;
  failed: boolean;
  disabled: boolean;
  onRetryFolders: () => void;
  onCreateFolder: (name: string) => Promise<AssetFolderLike | null>;
}) {
  const { t } = useTranslation("nodeFlow");
  const state = actions.state;
  if (!state) return null;
  if (state.message === "library.folderOperations.copyResultDeleted")
    return (
      <div
        className="col-span-full flex flex-wrap items-center justify-center gap-2 px-2 py-5 text-center text-xs text-muted-foreground"
        role="status"
      >
        <p>{t(state.message)}</p>
        <Button type="button" variant="ghost" onClick={actions.cancel}>
          {t("library.cancel")}
        </Button>
      </div>
    );
  if (state.action === "copy") {
    const fixed = actions.receipt?.action === "copy" ? actions.receipt.parentId : undefined;
    return (
      <NodeFlowLibraryUploadFolderDialog
        key={`${state.id}:${fixed ?? "choose"}`}
        purpose="folder-copy"
        movingFolderId={state.folder.id}
        fixedFolderId={fixed}
        disableDismiss={state.pending}
        folders={folders}
        disabled={disabled || state.pending}
        loading={loading}
        failed={failed}
        onRetry={onRetryFolders}
        onCancel={actions.cancel}
        onCreateFolder={onCreateFolder}
        onConfirm={(parentId) => {
          if (parentId !== null) void actions.submit(parentId, folders);
        }}
        message={state.message ? t(state.message) : null}
      />
    );
  }
  if (state.action === "delete")
    return (
      <AlertDialog
        open
        onOpenChange={(open) => {
          if (!open && !state.pending) actions.cancel();
        }}
      >
        <AlertDialogContent ref={nodeFlowWheelGuard} className="nodrag nopan nowheel">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("library.folderOperations.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("library.folderOperations.deleteDescription", { name: state.folder.name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {state.message && <p role="alert">{t(state.message)}</p>}
          <AlertDialogFooter>
            <Button type="button" variant="ghost" disabled={state.pending} onClick={actions.cancel}>
              {t("library.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={disabled || state.pending}
              onClick={() => void actions.submit()}
            >
              {t(state.pending ? "library.actions.pending" : "library.actions.delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  return (
    <div
      className="col-span-full flex flex-wrap items-center justify-center gap-2 px-2 py-5 text-center text-xs text-muted-foreground"
      aria-busy={state.pending}
    >
      <strong>{state.folder.name}</strong>
      {state.pending && <p role="status">{t("library.folderOperations.downloading")}</p>}
      {state.message && (
        <p role={state.message === "library.folderOperations.empty" ? "status" : "alert"}>
          {t(state.message)}
        </p>
      )}
      {!state.pending && (
        <Button
          type="button"
          variant="ghost"
          disabled={disabled}
          onClick={() => void actions.submit()}
        >
          {t("library.retry")}
        </Button>
      )}
      <Button type="button" variant="ghost" onClick={actions.cancel}>
        {t("library.cancel")}
      </Button>
    </div>
  );
}

export function LibraryFolderRecovery({
  actions,
  disabled,
  onResume,
}: {
  actions: LibraryFolderActions;
  disabled: boolean;
  onResume: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  if (!actions.receipt || actions.state) return null;
  return (
    <div
      className="col-span-full flex flex-wrap items-center justify-center gap-2 px-2 py-5 text-center text-xs text-muted-foreground"
      role="status"
    >
      <strong>{actions.receipt.folder.name}</strong>
      <p>{t("library.folderOperations.recoveryAvailable")}</p>
      <Button type="button" variant="ghost" disabled={disabled} onClick={onResume}>
        {t("library.folderOperations.resume")}
      </Button>
    </div>
  );
}
