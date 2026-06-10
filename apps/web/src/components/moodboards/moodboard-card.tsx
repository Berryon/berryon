import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  CheckIcon,
  DotsThreeIcon,
  ImagesSquareIcon,
  PencilSimpleIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import type { MoodboardSummary } from "@repo/shared";
import { useTranslation } from "react-i18next";

interface MoodboardCardProps {
  moodboard: MoodboardSummary;
  onEdit: (moodboard: MoodboardSummary) => void;
  onDuplicate: (moodboard: MoodboardSummary) => void;
  onDelete: (moodboard: MoodboardSummary) => void;
  selected?: boolean;
  onToggleSelected?: (moodboardId: string) => void;
}

const EMPTY_COLLAGE_SLOT_KEYS = ["empty-slot-0", "empty-slot-1", "empty-slot-2", "empty-slot-3"];

export function MoodboardCard({
  moodboard,
  onEdit,
  onDuplicate,
  onDelete,
  selected = false,
  onToggleSelected,
}: MoodboardCardProps) {
  const { t } = useTranslation("assets");
  const images = moodboard.previewImages.slice(0, 4);
  const emptySlotKeys = EMPTY_COLLAGE_SLOT_KEYS.slice(images.length);

  return (
    <article
      className={cn(
        "group relative overflow-hidden rounded-lg border bg-card/70 shadow-sm transition-colors hover:border-border/90",
        selected ? "border-primary/70 ring-2 ring-primary/20" : "border-border",
      )}
    >
      {onToggleSelected ? (
        <button
          type="button"
          className={cn(
            "absolute left-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-white/60 bg-black/45 text-white opacity-0 shadow-sm backdrop-blur-sm transition-opacity hover:bg-black/65 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            selected &&
              "border-primary bg-primary text-primary-foreground opacity-100 hover:bg-primary",
          )}
          onClick={(event) => {
            event.stopPropagation();
            onToggleSelected(moodboard.id);
          }}
          aria-pressed={selected}
          aria-label={t("moodboards.actions.select")}
        >
          {selected ? <CheckIcon className="h-3.5 w-3.5" weight="bold" /> : null}
        </button>
      ) : null}

      <button type="button" className="block w-full text-left" onClick={() => onEdit(moodboard)}>
        <div className="grid aspect-[4/3] grid-cols-2 grid-rows-2 gap-px bg-muted">
          {images.length > 0 ? (
            images.map((image) => (
              <div key={image.assetId} className="relative overflow-hidden bg-muted">
                <CdnImage
                  src={image.thumbnailUrl ?? image.url}
                  alt={image.title}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                />
              </div>
            ))
          ) : (
            <div className="col-span-2 row-span-2 flex items-center justify-center bg-muted/70">
              <ImagesSquareIcon className="h-9 w-9 text-muted-foreground" />
            </div>
          )}
          {images.length > 0 && images.length < 4
            ? emptySlotKeys.map((slotKey) => <div key={slotKey} className="bg-muted/70" />)
            : null}
        </div>
      </button>

      <div className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <button type="button" className="min-w-0 text-left" onClick={() => onEdit(moodboard)}>
            <h3 className="truncate text-sm font-semibold text-foreground">{moodboard.name}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t("moodboards.imageCount", { count: moodboard.imageCount })}
            </p>
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 rounded-lg">
                <DotsThreeIcon className="h-4 w-4" weight="bold" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onEdit(moodboard)}>
                <PencilSimpleIcon className="h-4 w-4" />
                {t("moodboards.actions.edit")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onDuplicate(moodboard)}>
                <ImagesSquareIcon className="h-4 w-4" />
                {t("moodboards.actions.duplicate")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onDelete(moodboard)} className="text-destructive">
                <TrashIcon className="h-4 w-4" />
                {t("moodboards.actions.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {moodboard.description || moodboard.styleSummary ? (
          <p className="line-clamp-2 min-h-8 text-xs leading-4 text-muted-foreground">
            {moodboard.description || moodboard.styleSummary}
          </p>
        ) : (
          <p className="min-h-8 text-xs leading-4 text-muted-foreground">
            {t("moodboards.emptySummary")}
          </p>
        )}

        {moodboard.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {moodboard.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-border bg-background px-1.5 py-0.5 text-[11px] text-muted-foreground"
              >
                {tag}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}
