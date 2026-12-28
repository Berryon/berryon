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
import type { LibraryAssetActions } from "./use-library-asset-actions";

export function NodeFlowLibraryAssetActionDialogs({
  actions,
  folders,
  foldersLoading,
  foldersFailed,
  onRetryFolders,
  onCreateFolder,
}: {
  actions: LibraryAssetActions;
  folders: readonly AssetFolderLike[];
  foldersLoading: boolean;
  foldersFailed: boolean;
  onRetryFolders: () => void;
  onCreateFolder: (name: string) => Promise<{ id: string; name: string } | null>;
}) {
  const { t } = useTranslation("nodeFlow");
  const state = actions.state;
  if (!state) return null;
  if (state.action === "rename")
    return (
      <div className="flex flex-wrap items-center justify-center gap-1 p-2 text-xs">
        {state.message && <p role="alert">{t(state.message)}</p>}
        <Button type="button" variant="ghost" disabled={state.pending} onClick={actions.cancel}>
          {t("library.cancel")}
        </Button>
      </div>
    );
  if (state.action === "move" || state.action === "duplicate")
    return (
      <NodeFlowLibraryUploadFolderDialog
        key={state.id}
        purpose={state.action === "move" ? "move" : "copy"}
        folders={folders}
        disabled={state.pending}
        loading={foldersLoading}
        failed={foldersFailed}
        onRetry={onRetryFolders}
        onCancel={actions.cancel}
        onConfirm={(folderId) => {
          void actions.submit({ folderId });
        }}
        onCreateFolder={onCreateFolder}
        message={state.message ? t(state.message) : null}
      />
    );
  if (state.action === "delete")
    return (
      <AlertDialog
        open
        onOpenChange={(open) => {
          if (!open && !state.pending) actions.cancel();
        }}
      >
        <AlertDialogContent className="nodrag nopan nowheel">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("library.actions.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("library.actions.deleteDescription", { title: state.asset.title })}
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
              disabled={state.pending}
              onClick={() => {
                void actions.submit();
              }}
            >
              {t(state.pending ? "library.actions.pending" : "library.actions.delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  return state.message ? (
    <div role="alert" className="flex flex-wrap items-center justify-center gap-1 p-2 text-xs">
      <p>{t(state.message)}</p>
      <Button
        type="button"
        variant="ghost"
        onClick={() => {
          void actions.submit();
        }}
      >
        {t("library.retry")}
      </Button>
      <Button type="button" variant="ghost" onClick={actions.cancel}>
        {t("library.cancel")}
      </Button>
    </div>
  ) : null;
}
