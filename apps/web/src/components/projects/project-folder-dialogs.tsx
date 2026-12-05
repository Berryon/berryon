import { WarningCircleIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  PROJECT_FOLDER_NAME_MAX_LENGTH,
  type ProjectFolderDialogController,
} from "@/lib/project-folder-tree";

/**
 * Create/rename/delete folder dialogs. The controller keeps the failed payload, so retry reuses the
 * exact target/name even if the input changed afterwards.
 */
export function ProjectFolderDialogs({ actions }: { actions: ProjectFolderDialogController }) {
  const { t } = useTranslation("projects");
  const snapshot = actions.snapshot();
  const open = snapshot !== null;
  const pending = snapshot?.pending ?? false;
  const failed = snapshot?.failed ?? false;
  const kind = snapshot?.kind ?? "create";
  const invalid = snapshot?.invalid ?? null;
  const nameInvalid = invalid === "empty" || invalid === "too-long" || invalid === "unchanged";

  const failureMessage =
    kind === "create"
      ? t("page.folderCreateFailed")
      : kind === "rename"
        ? t("page.folderRenameFailed")
        : t("page.folderDeleteFailed");
  const title =
    kind === "delete"
      ? t("page.deleteFolderTitle")
      : kind === "rename"
        ? t("page.renameFolder")
        : t("page.newFolder");
  const confirmLabel = kind === "delete" ? t("page.delete") : title;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) actions.cancel();
      }}
    >
      <DialogContent>
        {kind === "delete" ? (
          <>
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>
                {t("page.deleteFolderDescription", { name: snapshot?.target?.name ?? "" })}
              </DialogDescription>
            </DialogHeader>
            {failed && (
              <FolderFailure
                message={failureMessage}
                action={t("page.retry")}
                onRetry={actions.retry}
              />
            )}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={actions.cancel}>
                {t("page.cancel")}
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={pending}
                aria-busy={pending}
                onClick={() => void actions.submit()}
              >
                {t("page.delete")}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void actions.submit();
            }}
          >
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{t("page.folderNameLabel")}</DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Input
                autoFocus
                value={snapshot?.name ?? ""}
                maxLength={PROJECT_FOLDER_NAME_MAX_LENGTH}
                placeholder={t("page.folderNamePlaceholder")}
                aria-label={t("page.folderNameLabel")}
                aria-invalid={nameInvalid || failed || undefined}
                disabled={pending}
                onChange={(event) => actions.changeName(event.target.value)}
              />
            </div>
            {failed && (
              <FolderFailure
                message={failureMessage}
                action={t("page.retry")}
                onRetry={actions.retry}
              />
            )}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={actions.cancel}>
                {t("page.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={pending || nameInvalid || !(snapshot?.name.trim().length ?? 0)}
                aria-busy={pending}
              >
                {confirmLabel}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function FolderFailure({
  message,
  action,
  onRetry,
}: {
  message: string;
  action: string;
  onRetry: () => Promise<boolean>;
}) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
      <WarningCircleIcon className="h-4 w-4 shrink-0" aria-hidden />
      <span>{message}</span>
      <Button type="button" variant="ghost" size="sm" onClick={() => void onRetry()}>
        {action}
      </Button>
    </div>
  );
}
