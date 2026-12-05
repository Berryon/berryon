import { TrashIcon } from "@phosphor-icons/react";
import type { ExploreWorkSummary } from "@repo/shared";
import type { MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BerryonLoader } from "@/components/common/berryon-loader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useDeleteExploreWork } from "@/hooks/use-explore";

interface ExplorePostDeleteDialogProps {
  work: ExploreWorkSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ExplorePostDeleteDialog({
  work,
  open,
  onOpenChange,
}: ExplorePostDeleteDialogProps) {
  const { t } = useTranslation("projects");
  const deleteWork = useDeleteExploreWork();

  const handleDelete = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (!work) {
      return;
    }

    try {
      await deleteWork.mutateAsync({ workId: work.id });
      toast.success(t("profile.delete.toast.deleted"));
      onOpenChange(false);
    } catch {
      toast.error(t("profile.delete.toast.failed"));
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("profile.delete.title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("profile.delete.description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteWork.isPending}>
            {t("profile.delete.actions.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            disabled={!work || deleteWork.isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {deleteWork.isPending ? (
              <BerryonLoader size="inline" />
            ) : (
              <TrashIcon aria-hidden="true" className="size-4" />
            )}
            {t("profile.delete.actions.delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
