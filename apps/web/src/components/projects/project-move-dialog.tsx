import { WarningCircle } from "@phosphor-icons/react";
import { type ReactElement, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useProjectActions } from "@/hooks/use-project-actions";
import { useProjectFolders } from "@/hooks/use-project-folders";
import {
  PROJECT_ACTION_ERROR_MAX_AGE_MS,
  validateProjectFolderMove,
} from "@/lib/project-action-state";
import { ProjectFolderPicker } from "./project-folder-picker";

export interface ProjectMoveDialogProject {
  id: string;
  name: string;
  folderId?: string | null;
}

export interface ProjectMoveDialogProps {
  project: ProjectMoveDialogProject;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Menus and dialogs portal out of the card, but still bubble through its React tree. */
function stopCardEvent(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

/**
 * Move-to-folder confirmation. The failed target is kept in the shared project action
 * store, so Retry re-sends the same {projectId, folderId} payload even if the user
 * changes the visible selection afterwards.
 */
export function ProjectMoveDialog(props: ProjectMoveDialogProps): ReactElement | null {
  const { t } = useTranslation(["projects", "common"]);
  const actions = useProjectActions(`project:${props.project.id}`);
  const folders = useProjectFolders({ enabled: props.open });
  const [targetFolderId, setTargetFolderId] = useState<string | null>(
    props.project.folderId ?? null,
  );
  const { pending, error, errorAt, clearError } = actions;
  const errorAction = error?.action ?? null;
  const moveFailed = props.open && errorAction?.kind === "move";
  const validation = validateProjectFolderMove(props.project.folderId, targetFolderId);
  const staleError = errorAt !== null && Date.now() - errorAt > PROJECT_ACTION_ERROR_MAX_AGE_MS;

  useEffect(() => {
    if (props.open) setTargetFolderId(props.project.folderId ?? null);
  }, [props.open, props.project.folderId]);

  useEffect(() => {
    if (staleError) clearError();
  }, [clearError, staleError]);

  if (!props.open) return null;

  const close = () => {
    if (pending) return;
    clearError();
    props.onOpenChange(false);
  };

  const confirmMove = async () => {
    if (pending || !validation.ok) return;
    const result = await actions.moveProject(
      { id: props.project.id, name: props.project.name, folderId: props.project.folderId ?? null },
      targetFolderId,
    );
    if (result.ok) {
      toast.success(t("page.folderMoved"));
      clearError();
      props.onOpenChange(false);
    }
  };

  const retryMove = async () => {
    const result = await actions.retry();
    if (result?.ok) {
      toast.success(t("page.folderMoved"));
      clearError();
      props.onOpenChange(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogContent className="sm:max-w-md" onClick={stopCardEvent}>
        <DialogHeader>
          <DialogTitle>{t("page.moveDialogTitle", { name: props.project.name })}</DialogTitle>
          <DialogDescription>{t("page.chooseFolder")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {folders.isLoading && (
            <p role="status" className="text-sm text-muted-foreground">
              {t("common:status.loading")}
            </p>
          )}
          {folders.isError && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 text-sm text-destructive"
            >
              <WarningCircle className="h-4 w-4 shrink-0" aria-hidden />
              <span>{t("page.folderLoadFailed")}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={folders.isLoading}
                onClick={() => void folders.refetch()}
              >
                {t("page.retry")}
              </Button>
            </div>
          )}
          <ProjectFolderPicker
            folders={folders.folders}
            value={targetFolderId}
            onChange={setTargetFolderId}
            disabled={pending}
          />
        </div>
        {moveFailed && (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
            <WarningCircle className="h-4 w-4 shrink-0" aria-hidden />
            <span>{t("page.folderMoveFailed")}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => void retryMove()}
            >
              {t("page.retry")}
            </Button>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={close}>
            {t("page.cancel")}
          </Button>
          <Button
            type="button"
            disabled={pending || !validation.ok}
            aria-busy={pending}
            onClick={() => void confirmMove()}
          >
            {t("page.moveToFolder")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
