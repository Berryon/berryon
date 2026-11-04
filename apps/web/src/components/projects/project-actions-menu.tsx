import {
  DotsThreeVertical,
  FolderSimple,
  PencilSimple,
  Trash,
  WarningCircle,
} from "@phosphor-icons/react";
import { type ReactElement, useEffect, useState } from "react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useProjectActions } from "@/hooks/use-project-actions";
import {
  PROJECT_ACTION_ERROR_MAX_AGE_MS,
  PROJECT_NAME_MAX_LENGTH,
  validateProjectName,
} from "@/lib/project-action-state";
import { ProjectMoveDialog } from "./project-move-dialog";

export interface ProjectActionSummary {
  id: string;
  name: string;
  editorType?: "canvas" | "flow";
  folderId?: string | null;
}

function ActionError(props: {
  message: string;
  retryLabel: string;
  pending: boolean;
  onRetry: () => void;
}) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
      <WarningCircle className="h-4 w-4 shrink-0" aria-hidden />
      <span>{props.message}</span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={props.pending}
        onClick={props.onRetry}
      >
        {props.retryLabel}
      </Button>
    </div>
  );
}

/** Keep card link navigation from firing when the menu trigger is clicked. */
function stopTriggerNavigation(event: { preventDefault: () => void; stopPropagation: () => void }) {
  event.preventDefault();
  event.stopPropagation();
}

/** Dialogs and menus are portaled but still bubble through the card link's React tree. */
function stopCardEvent(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

/** Rename/delete menu for one project card or list row. */
export function ProjectActionsMenu(props: { project: ProjectActionSummary }): ReactElement {
  const { t } = useTranslation("projects");
  const actions = useProjectActions(`project:${props.project.id}`);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [moveOpen, setMoveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { pending, error, errorAt, clearError } = actions;
  const errorAction = error?.action ?? null;
  const renameFailed = renameOpen && errorAction?.kind === "rename";
  const deleteFailed = deleteOpen && errorAction?.kind === "delete";
  const renameValidation = validateProjectName(renameValue, props.project.name);
  const staleError = errorAt !== null && Date.now() - errorAt > PROJECT_ACTION_ERROR_MAX_AGE_MS;

  useEffect(() => {
    if (staleError) clearError();
  }, [clearError, staleError]);

  // Delete removes the card optimistically before the request settles, so a failed
  // delete re-opens its confirmation on the row that remounts after the rollback.
  useEffect(() => {
    if (staleError || !errorAction || pending) return;
    if (errorAction.kind === "delete" && !deleteOpen) {
      setDeleteOpen(true);
      return;
    }
    if (errorAction.kind === "rename" && !renameOpen) {
      setRenameValue(errorAction.payload.name);
      setRenameOpen(true);
    }
  }, [deleteOpen, errorAction, pending, renameOpen, staleError]);

  const openRename = () => {
    clearError();
    setRenameValue(props.project.name);
    setRenameOpen(true);
  };

  const closeRename = () => {
    if (pending) return;
    setRenameOpen(false);
    clearError();
  };

  const submitRename = async () => {
    if (pending || !renameValidation.ok) return;
    const result = await actions.renameProject(
      { id: props.project.id, name: props.project.name },
      renameValidation.name,
    );
    if (result.ok) {
      setRenameOpen(false);
      clearError();
    }
  };

  const retryRename = async () => {
    const result = await actions.retry();
    if (result?.ok) {
      setRenameOpen(false);
      clearError();
    }
  };

  const openMove = () => {
    clearError();
    setMoveOpen(true);
  };

  const openDelete = () => {
    clearError();
    setDeleteOpen(true);
  };

  const closeDelete = () => {
    if (pending) return;
    setDeleteOpen(false);
    clearError();
  };

  const submitDelete = async () => {
    if (pending) return;
    const result = await actions.deleteProject({
      id: props.project.id,
      name: props.project.name,
    });
    if (result.ok) {
      setDeleteOpen(false);
      clearError();
    }
  };

  const retryDelete = async () => {
    const result = await actions.retry();
    if (result?.ok) {
      setDeleteOpen(false);
      clearError();
    }
  };

  return (
    // display:contents keeps card layout while catching portaled clicks that would
    // otherwise bubble through React's tree into the project card link.
    // biome-ignore lint/a11y/noStaticElementInteractions: guard portaled menu/dialog events from the card link
    <div role="presentation" className="contents" onClick={stopCardEvent} onKeyDown={stopCardEvent}>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="secondary"
            size="icon"
            className="h-9 w-9 border border-white/10 bg-black/55 hover:bg-black/70"
            aria-label={t("page.actionsLabel")}
            disabled={pending}
            onClick={stopTriggerNavigation}
          >
            <DotsThreeVertical className="h-5 w-5" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="bottom" sideOffset={4} onClick={stopCardEvent}>
          <DropdownMenuItem
            disabled={pending}
            onClick={(event) => {
              event.stopPropagation();
              openRename();
            }}
          >
            <PencilSimple className="mr-2 h-4 w-4" aria-hidden />
            {t("page.rename")}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={pending}
            onClick={(event) => {
              event.stopPropagation();
              openMove();
            }}
          >
            <FolderSimple className="mr-2 h-4 w-4" aria-hidden />
            {t("page.moveToFolder")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            disabled={pending}
            onClick={(event) => {
              event.stopPropagation();
              openDelete();
            }}
          >
            <Trash className="mr-2 h-4 w-4" aria-hidden />
            {t("page.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ProjectMoveDialog
        project={props.project}
        open={moveOpen}
        onOpenChange={(open) => {
          if (open) setMoveOpen(true);
          else setMoveOpen(false);
        }}
      />

      <Dialog
        open={renameOpen}
        onOpenChange={(open) => {
          if (!open) closeRename();
        }}
      >
        <DialogContent onClick={stopCardEvent}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submitRename();
            }}
          >
            <DialogHeader>
              <DialogTitle>{t("page.rename")}</DialogTitle>
              <DialogDescription>{t("page.nameLabel")}</DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Input
                autoFocus
                value={renameValue}
                onChange={(event) => setRenameValue(event.target.value)}
                placeholder={t("page.namePlaceholder")}
                maxLength={PROJECT_NAME_MAX_LENGTH}
                disabled={pending}
              />
            </div>
            {renameFailed && (
              <ActionError
                message={t("page.renameFailed")}
                retryLabel={t("page.retry")}
                pending={pending}
                onRetry={() => void retryRename()}
              />
            )}
            <DialogFooter className="mt-4">
              <Button type="button" variant="outline" disabled={pending} onClick={closeRename}>
                {t("page.cancel")}
              </Button>
              <Button type="submit" disabled={pending || !renameValidation.ok} aria-busy={pending}>
                {t("page.rename")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!open) closeDelete();
        }}
      >
        <DialogContent onClick={stopCardEvent}>
          <DialogHeader>
            <DialogTitle>{t("page.deleteConfirm.title")}</DialogTitle>
            <DialogDescription>
              {t("page.deleteNamedDescription", { name: props.project.name })}
            </DialogDescription>
          </DialogHeader>
          {deleteFailed && (
            <ActionError
              message={t("page.deleteFailed")}
              retryLabel={t("page.retry")}
              pending={pending}
              onRetry={() => void retryDelete()}
            />
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={closeDelete}>
              {t("page.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              aria-busy={pending}
              onClick={() => void submitDelete()}
            >
              {t("page.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
