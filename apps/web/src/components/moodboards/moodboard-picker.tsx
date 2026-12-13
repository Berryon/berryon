import {
  CaretDownIcon,
  CheckIcon,
  ImagesSquareIcon,
  PencilSimpleIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { MoodboardSummary } from "@repo/shared";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { toast } from "sonner";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  type MenuPopoverControl,
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useMoodboardList, useUpdateMoodboard } from "@/hooks/use-moodboards";
import { isComposingKey } from "@/lib/ime-keyboard";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useMoodboardStore } from "@/stores/use-moodboard-store";

interface MoodboardPickerProps {
  projectId: string | null;
  className?: string;
  menuControl?: MenuPopoverControl;
}

function isMoodboardSelectable(moodboard: MoodboardSummary) {
  return moodboard.imageCount > 0;
}

export function MoodboardPicker({ projectId, className, menuControl }: MoodboardPickerProps) {
  const { t } = useTranslation("canvas");
  const [internalOpen, setInternalOpen] = useState(false);
  const open = menuControl?.open ?? internalOpen;
  const setOpen = menuControl?.onOpenChange ?? setInternalOpen;
  const activeMoodboardId = useMoodboardStore((state) =>
    projectId ? (state.activeByProject[projectId] ?? null) : null,
  );
  const setActiveMoodboard = useMoodboardStore((state) => state.setActiveMoodboard);
  const clearActiveMoodboard = useMoodboardStore((state) => state.clearActiveMoodboard);
  const shouldLoadMoodboards = Boolean(projectId && (open || activeMoodboardId));
  const { data, isLoading } = useMoodboardList({ enabled: shouldLoadMoodboards });
  const updateMoodboard = useUpdateMoodboard();
  const moodboards = data?.items ?? [];
  const imageMoodboards = useMemo(
    () => moodboards.filter((moodboard) => isMoodboardSelectable(moodboard)),
    [moodboards],
  );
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

  const triggerLabel =
    activeMoodboard?.name ??
    (activeMoodboardId ? t("moodboardPicker.selected") : t("moodboardPicker.empty"));
  let triggerTitle = t("moodboardPicker.empty");
  if (activeMoodboardId) triggerTitle = t("moodboardPicker.selected");
  if (activeMoodboard) {
    triggerTitle = t("moodboardPicker.activeTitle", { name: activeMoodboard.name });
  }

  const handleSelect = (moodboard: MoodboardSummary) => {
    if (!projectId) return;
    if (!isMoodboardSelectable(moodboard)) return;
    setActiveMoodboard(projectId, moodboard.id);
    setOpen(false);
  };

  const handleRename = async (moodboard: MoodboardSummary, name: string) => {
    await updateMoodboard.mutateAsync({
      moodboardId: moodboard.id,
      name,
    });
  };

  const handleClear = () => {
    if (!projectId) return;
    clearActiveMoodboard(projectId);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {menuControl ? (
        <PopoverAnchor virtualRef={menuControl.anchorRef} />
      ) : (
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={!projectId}
            className={cn(
              "relative flex h-8 min-w-0 max-w-[190px] items-center gap-1.5 rounded-[9px] px-2.5 text-xs transition-colors disabled:opacity-45",
              activeMoodboardId
                ? "bg-foreground/10 text-foreground hover:bg-foreground/15"
                : "bg-muted/65 text-muted-foreground hover:bg-accent/85 hover:text-foreground",
              className,
            )}
            aria-label={triggerTitle}
            title={triggerTitle}
          >
            <ImagesSquareIcon
              className="h-3.5 w-3.5 shrink-0"
              weight={activeMoodboardId ? "fill" : "regular"}
            />
            <span className="min-w-0 truncate font-medium">{triggerLabel}</span>
            <CaretDownIcon className="h-3 w-3 shrink-0" />
          </button>
        </PopoverTrigger>
      )}

      <PopoverContent
        onEscapeKeyDown={(event) => {
          // Let the rename input cancel before moving focus would save on blur.
          if (event.target instanceof HTMLInputElement) {
            event.preventDefault();
            return;
          }
          menuControl?.anchorRef.current?.focus();
        }}
        align="start"
        sideOffset={8}
        className="z-320 w-80 rounded-lg border-border/80 p-2 shadow-lg"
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
              <BerryonLoader size="region" label={t("moodboardPicker.loading")} />
            </div>
          ) : imageMoodboards.length > 0 ? (
            <div className="space-y-1">
              {imageMoodboards.map((moodboard) => (
                <MoodboardPickerItem
                  key={moodboard.id}
                  moodboard={moodboard}
                  selected={moodboard.id === activeMoodboardId}
                  onSelect={handleSelect}
                  onRename={handleRename}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-md border border-dashed border-border px-3 py-8 text-center">
              <ImagesSquareIcon className="mx-auto h-7 w-7 text-muted-foreground" />
              <p className="mt-2 text-xs font-medium text-foreground">
                {moodboards.length > 0
                  ? t("moodboardPicker.emptyImageList")
                  : t("moodboardPicker.emptyList")}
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
  onSelect: (moodboard: MoodboardSummary) => void;
  onRename: (moodboard: MoodboardSummary, name: string) => Promise<void>;
}

function MoodboardPickerItem({
  moodboard,
  selected,
  onSelect,
  onRename,
}: MoodboardPickerItemProps) {
  const { t } = useTranslation("canvas");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(moodboard.name);
  const preview = moodboard.coverImage ?? moodboard.previewImages[0] ?? null;
  const subtitle =
    moodboard.styleSummary || t("moodboardPicker.imageCount", { count: moodboard.imageCount });

  useEffect(() => {
    if (!editing) setName(moodboard.name);
  }, [editing, moodboard.name]);

  const saveRename = async () => {
    const nextName = name.trim();
    setEditing(false);
    if (!nextName || nextName === moodboard.name) {
      setName(moodboard.name);
      return;
    }
    try {
      await onRename(moodboard, nextName);
    } catch {
      setName(moodboard.name);
      toast.error(t("moodboardPicker.renameFailed"));
    }
  };

  const handleRenameSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void saveRename();
  };

  return (
    <div
      className={cn(
        "group flex w-full items-center gap-2 rounded-md transition-colors",
        selected ? "bg-accent text-accent-foreground" : "hover:bg-accent/70",
      )}
    >
      {editing ? (
        <div className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2">
          <MoodboardPickerPreview preview={preview} />
          <form onSubmit={handleRenameSubmit} className="min-w-0 flex-1">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              onBlur={() => {
                void saveRename();
              }}
              onKeyDown={(event) => {
                if (isComposingKey(event.nativeEvent)) return;
                if (event.key === "Escape") {
                  event.preventDefault();
                  setName(moodboard.name);
                  setEditing(false);
                }
              }}
              autoFocus
              className="h-7 rounded-md bg-background px-2 text-xs font-semibold"
            />
          </form>
        </div>
      ) : (
        <>
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-left"
            onClick={() => onSelect(moodboard)}
          >
            <MoodboardPickerPreview preview={preview} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-foreground">{moodboard.name}</p>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{subtitle}</p>
            </div>
          </button>
          <button
            type="button"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-background/70 hover:text-foreground group-hover:opacity-100 group-focus-within:opacity-100"
            aria-label={t("moodboardPicker.rename")}
            onClick={(event) => {
              event.stopPropagation();
              setEditing(true);
            }}
          >
            <PencilSimpleIcon className="h-3.5 w-3.5" />
          </button>
        </>
      )}
      {selected ? <CheckIcon className="mr-2 h-4 w-4 shrink-0" weight="bold" /> : null}
    </div>
  );
}

function MoodboardPickerPreview({
  preview,
}: {
  preview: MoodboardSummary["coverImage"] | MoodboardSummary["previewImages"][number] | null;
}) {
  return (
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
  );
}
