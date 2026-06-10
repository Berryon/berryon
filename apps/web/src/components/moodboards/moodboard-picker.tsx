import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMoodboardList } from "@/hooks/use-moodboards";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useMoodboardStore } from "@/stores/use-moodboard-store";
import {
  CaretDownIcon,
  CheckIcon,
  ImagesSquareIcon,
  SpinnerGapIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { MoodboardSummary } from "@repo/shared";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { toast } from "sonner";

interface MoodboardPickerProps {
  projectId: string | null;
  className?: string;
  variant?: "floating" | "composer";
}

function isMoodboardSelectable(moodboard: MoodboardSummary) {
  return moodboard.imageCount > 0 || moodboard.styleSummary.trim().length > 0;
}

export function MoodboardPicker({
  projectId,
  className,
  variant = "floating",
}: MoodboardPickerProps) {
  const { t } = useTranslation("canvas");
  const [open, setOpen] = useState(false);
  const activeMoodboardId = useMoodboardStore((state) =>
    projectId ? (state.activeByProject[projectId] ?? null) : null,
  );
  const setActiveMoodboard = useMoodboardStore((state) => state.setActiveMoodboard);
  const clearActiveMoodboard = useMoodboardStore((state) => state.clearActiveMoodboard);
  const { data, isLoading } = useMoodboardList({ enabled: Boolean(projectId) });
  const moodboards = data?.items ?? [];
  const activeMoodboard = useMemo(
    () => moodboards.find((moodboard) => moodboard.id === activeMoodboardId) ?? null,
    [activeMoodboardId, moodboards],
  );

  useEffect(() => {
    if (!projectId || !activeMoodboardId || isLoading || !data) return;
    if (!activeMoodboard) {
      clearActiveMoodboard(projectId);
      toast.info(t("moodboardPicker.clearedUnavailable"));
      return;
    }
    if (!isMoodboardSelectable(activeMoodboard)) {
      clearActiveMoodboard(projectId);
      toast.info(t("moodboardPicker.clearedUnavailable"));
    }
  }, [activeMoodboard, activeMoodboardId, clearActiveMoodboard, data, isLoading, projectId, t]);

  const isComposer = variant === "composer";
  const triggerLabel = activeMoodboard?.name ?? t("moodboardPicker.empty");

  const handleSelect = (moodboard: MoodboardSummary) => {
    if (!projectId) return;
    if (!isMoodboardSelectable(moodboard)) return;
    setActiveMoodboard(projectId, moodboard.id);
    setOpen(false);
  };

  const handleClear = () => {
    if (!projectId) return;
    clearActiveMoodboard(projectId);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={!projectId}
          className={cn(
            "flex h-8 min-w-0 max-w-[190px] items-center gap-1.5 rounded-[9px] px-2.5 text-xs transition-colors disabled:opacity-45",
            activeMoodboard
              ? "bg-foreground/10 text-foreground hover:bg-foreground/15"
              : "bg-muted/65 text-muted-foreground hover:bg-accent/85 hover:text-foreground",
            isComposer && "h-7 max-w-[170px] rounded-md px-2 text-[11px]",
            className,
          )}
          title={
            activeMoodboard
              ? t("moodboardPicker.activeTitle", { name: activeMoodboard.name })
              : t("moodboardPicker.empty")
          }
        >
          <ImagesSquareIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 truncate font-medium">{triggerLabel}</span>
          <CaretDownIcon className="h-3 w-3 shrink-0" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={8}
        className="z-[320] w-80 rounded-lg border-border/80 p-2 shadow-lg"
      >
        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">{t("moodboardPicker.title")}</p>
            {activeMoodboard ? (
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {t("moodboardPicker.active", { name: activeMoodboard.name })}
              </p>
            ) : null}
          </div>
          {activeMoodboard ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 rounded-md px-2 text-[11px]"
              onClick={handleClear}
            >
              <XIcon className="h-3.5 w-3.5" />
              {t("moodboardPicker.clear")}
            </Button>
          ) : null}
        </div>

        <div className="mt-1 max-h-72 overflow-y-auto pr-1">
          {isLoading ? (
            <div className="flex h-24 items-center justify-center gap-2 text-xs text-muted-foreground">
              <SpinnerGapIcon className="h-3.5 w-3.5 animate-spin" />
              {t("moodboardPicker.loading")}
            </div>
          ) : moodboards.length > 0 ? (
            <div className="space-y-1">
              {moodboards.map((moodboard) => (
                <MoodboardPickerItem
                  key={moodboard.id}
                  moodboard={moodboard}
                  selected={moodboard.id === activeMoodboardId}
                  disabled={!isMoodboardSelectable(moodboard)}
                  onSelect={handleSelect}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-md border border-dashed border-border px-3 py-8 text-center">
              <ImagesSquareIcon className="mx-auto h-7 w-7 text-muted-foreground" />
              <p className="mt-2 text-xs font-medium text-foreground">
                {t("moodboardPicker.emptyList")}
              </p>
            </div>
          )}
        </div>

        <div className="mt-2 border-t border-border/70 pt-2">
          <Button asChild variant="ghost" size="sm" className="h-8 w-full rounded-md text-xs">
            <Link to={ROUTES.MOODBOARDS}>{t("moodboardPicker.manage")}</Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface MoodboardPickerItemProps {
  moodboard: MoodboardSummary;
  selected: boolean;
  disabled: boolean;
  onSelect: (moodboard: MoodboardSummary) => void;
}

function MoodboardPickerItem({
  moodboard,
  selected,
  disabled,
  onSelect,
}: MoodboardPickerItemProps) {
  const { t } = useTranslation("canvas");
  const preview = moodboard.coverImage ?? moodboard.previewImages[0] ?? null;
  const subtitle = disabled
    ? t("moodboardPicker.unavailable")
    : moodboard.styleSummary || t("moodboardPicker.imageCount", { count: moodboard.imageCount });

  return (
    <button
      type="button"
      disabled={disabled}
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-2 py-2 text-left transition-colors",
        selected ? "bg-accent text-accent-foreground" : "hover:bg-accent/70",
        disabled && "cursor-not-allowed opacity-50 hover:bg-transparent",
      )}
      onClick={() => onSelect(moodboard)}
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
        {preview ? (
          <CdnImage
            src={preview.thumbnailUrl ?? preview.url}
            alt={preview.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <ImagesSquareIcon className="h-5 w-5 text-muted-foreground" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-foreground">{moodboard.name}</p>
        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{subtitle}</p>
      </div>
      {selected ? <CheckIcon className="h-4 w-4 shrink-0" weight="bold" /> : null}
    </button>
  );
}
