import { PlusIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type AssetFolderLike, assetFolderDescendantIds } from "@/lib/asset-folder-tree";
import { isComposingKey } from "@/lib/ime-keyboard";
import { FolderTreePicker } from "./folder-tree-picker";
import { nodeFlowWheelGuard } from "./wheel-guard";

export function NodeFlowLibraryUploadFolderDialog({
  purpose = "upload",
  message,
  movingFolderId,
  fixedFolderId,
  disableDismiss = false,
  folders,
  disabled,
  loading,
  failed,
  onRetry,
  onCancel,
  onConfirm,
  onCreateFolder,
}: {
  purpose?: "upload" | "move" | "copy" | "folder-move" | "folder-copy";
  movingFolderId?: string;
  fixedFolderId?: string;
  disableDismiss?: boolean;
  message?: string | null;
  folders: readonly AssetFolderLike[];
  disabled: boolean;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onCancel: () => void;
  onConfirm: (folderId: string | null) => void;
  onCreateFolder: (name: string) => Promise<{ id: string; name: string } | null>;
}) {
  const { t } = useTranslation("nodeFlow");
  const titles = {
    upload: ["library.chooseUploadFolder", "library.chooseUploadFolderDescription"],
    move: ["library.chooseMoveFolder", "library.chooseMoveFolderDescription"],
    copy: ["library.chooseCopyFolder", "library.chooseCopyFolderDescription"],
    "folder-move": ["library.chooseMoveFolder", "library.chooseFolderMoveDescription"],
    "folder-copy": ["library.chooseCopyFolder", "library.folderOperations.chooseCopyDescription"],
  } as const;
  const [title, description] = titles[purpose];
  const [folderId, setFolderId] = useState<string | null | undefined>(fixedFolderId);
  const [creating, setCreating] = useState(false);
  const newFolderButton = useRef<HTMLButtonElement>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [createFailed, setCreateFailed] = useState(false);
  const isFolderAction = purpose === "folder-move" || purpose === "folder-copy";
  const blockedIds =
    isFolderAction && movingFolderId
      ? assetFolderDescendantIds(folders, movingFolderId)
      : new Set<string>();
  const validSelection =
    fixedFolderId !== undefined ||
    (!loading &&
      !failed &&
      (folderId === null
        ? !isFolderAction
        : folderId !== undefined &&
          folders.some((folder) => folder.id === folderId) &&
          !blockedIds.has(folderId)) &&
      (!isFolderAction ||
        Boolean(movingFolderId && folders.some((folder) => folder.id === movingFolderId))));
  const submit = async () => {
    if (pending || disabled) return;
    if (!name.trim()) {
      setCreating(false);
      setName("");
      return;
    }
    setPending(true);
    setCreateFailed(false);
    const folder = await onCreateFolder(name.trim());
    setPending(false);
    if (folder) {
      setCreating(false);
      setName("");
    } else setCreateFailed(true);
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !disableDismiss) onCancel();
      }}
    >
      <DialogContent
        hideCloseButton={disableDismiss}
        ref={nodeFlowWheelGuard}
        className="nf-library-upload-dialog nodrag nopan nowheel"
        srDescription={t(description)}
        onEscapeKeyDown={(event) => {
          if (!creating) return;
          event.preventDefault();
          if (isComposingKey(event) || pending) return;
          setCreating(false);
          setName("");
          requestAnimationFrame(() => newFolderButton.current?.focus());
        }}
      >
        <DialogTitle>{t(title)}</DialogTitle>
        <Tabs value="personal">
          <TabsList>
            <TabsTrigger value="personal">{t("library.personal")}</TabsTrigger>
            <TabsTrigger value="team" disabled>
              {t("library.team")} · {t("library.unavailable")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="personal">
            {loading && <p role="status">{t("library.loading")}</p>}
            {failed && (
              <div role="alert">
                {t("library.loadFailed")}
                <Button type="button" variant="ghost" onClick={onRetry}>
                  {t("library.retry")}
                </Button>
              </div>
            )}
            <div className="nf-library-upload-folders">
              <FolderTreePicker
                folders={folders}
                value={folderId}
                onChange={setFolderId}
                disabled={disabled || pending || loading || failed || fixedFolderId !== undefined}
                disabledFolderIds={blockedIds}
                unfiledLabel={isFolderAction ? undefined : t("library.unfiled")}
              />
            </div>
            {creating ? (
              <Input
                autoFocus
                value={name}
                maxLength={100}
                disabled={pending || disabled}
                aria-label={t("library.folderName")}
                placeholder={t("library.folderName")}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (isComposingKey(event.nativeEvent)) return;
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void submit();
                  }
                }}
                onBlur={() => {
                  if (!name.trim() && !pending) setCreating(false);
                }}
              />
            ) : (
              <Button
                ref={newFolderButton}
                type="button"
                variant="ghost"
                disabled={disabled || pending || fixedFolderId !== undefined}
                onClick={() => {
                  setCreating(true);
                  setCreateFailed(false);
                }}
              >
                <PlusIcon />
                {t("library.newFolder")}
              </Button>
            )}
            {createFailed && <p role="alert">{t("library.createFailed")}</p>}
          </TabsContent>
        </Tabs>
        {message && <p role="alert">{message}</p>}
        <footer className="nf-library-upload-footer">
          <Button type="button" variant="ghost" disabled={disableDismiss} onClick={onCancel}>
            {t("library.cancel")}
          </Button>
          <Button
            type="button"
            disabled={!validSelection || disabled || pending}
            onClick={() => {
              if (validSelection && folderId !== undefined) onConfirm(folderId);
            }}
          >
            {t("library.confirm")}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
