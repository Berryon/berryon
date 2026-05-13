import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DotsThreeVertical, ImageSquare, PencilSimple, Trash } from "@phosphor-icons/react";
import type { ExploreWorkSummary } from "@repo/shared";
import { useTranslation } from "react-i18next";

interface ExploreWorkOwnerActionsProps {
  work: ExploreWorkSummary;
  onEdit: (work: ExploreWorkSummary) => void;
  onManageMedia: (work: ExploreWorkSummary) => void;
  onDelete: (work: ExploreWorkSummary) => void;
}

export function ExploreWorkOwnerActions({
  work,
  onEdit,
  onManageMedia,
  onDelete,
}: ExploreWorkOwnerActionsProps) {
  const { t } = useTranslation("projects");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          aria-label={t("profile.postActions.menu", { title: work.title })}
          className="h-8 w-8 border border-border/80 bg-background/80 backdrop-blur-xl hover:bg-accent"
        >
          <DotsThreeVertical className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onEdit(work)}>
          <PencilSimple className="h-4 w-4" aria-hidden="true" />
          {t("profile.postActions.editDetails")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onManageMedia(work)}>
          <ImageSquare className="h-4 w-4" aria-hidden="true" />
          {t("profile.postActions.manageMedia")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => onDelete(work)}
          className="text-destructive focus:text-destructive"
        >
          <Trash className="h-4 w-4" aria-hidden="true" />
          {t("profile.postActions.delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
