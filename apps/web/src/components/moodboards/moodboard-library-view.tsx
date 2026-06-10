import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  useCreateMoodboard,
  useDeleteMoodboard,
  useDuplicateMoodboard,
  useMoodboardList,
} from "@/hooks/use-moodboards";
import { getMoodboardRoute } from "@/lib/routes";
import {
  CaretDownIcon,
  MagnifyingGlassIcon,
  PlusCircleIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import type { MoodboardSummary } from "@repo/shared";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { MoodboardCard } from "./moodboard-card";

type MoodboardViewFilter = "all" | "selected";
type MoodboardSortMode = "latest" | "oldest" | "alphabetical" | "imageCount";

export function MoodboardLibraryView() {
  const { t } = useTranslation("assets");
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [viewFilter, setViewFilter] = useState<MoodboardViewFilter>("all");
  const [sortMode, setSortMode] = useState<MoodboardSortMode>("latest");
  const [selectedMoodboardIds, setSelectedMoodboardIds] = useState<Set<string>>(() => new Set());
  const { data, isLoading } = useMoodboardList({ search });
  const createMoodboard = useCreateMoodboard();
  const deleteMoodboard = useDeleteMoodboard();
  const duplicateMoodboard = useDuplicateMoodboard();
  const items = data?.items ?? [];
  const selectedCount = selectedMoodboardIds.size;

  const sortOptions: Array<{ value: MoodboardSortMode; label: string }> = [
    { value: "alphabetical", label: t("moodboards.sort.alphabetical") },
    { value: "oldest", label: t("moodboards.sort.oldest") },
    { value: "latest", label: t("moodboards.sort.latest") },
    { value: "imageCount", label: t("moodboards.sort.imageCount") },
  ];
  const sortLabel = sortOptions.find((option) => option.value === sortMode)?.label;

  const visibleItems = useMemo(() => {
    const filtered =
      viewFilter === "selected"
        ? items.filter((moodboard) => selectedMoodboardIds.has(moodboard.id))
        : items;
    return [...filtered].sort((a, b) => {
      if (sortMode === "alphabetical") {
        return a.name.localeCompare(b.name);
      }
      if (sortMode === "oldest") {
        return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      }
      if (sortMode === "imageCount") {
        return b.imageCount - a.imageCount;
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [items, selectedMoodboardIds, sortMode, viewFilter]);

  const emptyTitle =
    viewFilter === "selected"
      ? t("moodboards.empty.selectedTitle")
      : search.trim()
        ? t("moodboards.empty.noMatchesTitle")
        : t("moodboards.empty.title");
  const emptyDescription =
    viewFilter === "selected"
      ? t("moodboards.empty.selectedDescription")
      : search.trim()
        ? t("moodboards.empty.noMatchesDescription")
        : t("moodboards.empty.description");

  const handleCreate = async () => {
    const moodboard = await createMoodboard.mutateAsync({
      name: t("moodboards.untitled"),
    });
    if (!moodboard) return;
    navigate(getMoodboardRoute(moodboard.id));
  };

  const handleOpen = (moodboard: MoodboardSummary) => {
    navigate(getMoodboardRoute(moodboard.id));
  };

  const handleDuplicate = (moodboard: MoodboardSummary) => {
    duplicateMoodboard.mutate({
      moodboardId: moodboard.id,
      name: t("moodboards.copyName", { name: moodboard.name }),
    });
  };

  const handleDelete = (moodboard: MoodboardSummary) => {
    if (!window.confirm(t("moodboards.confirmDelete.description"))) return;
    deleteMoodboard.mutate(moodboard.id);
    setSelectedMoodboardIds((current) => {
      const next = new Set(current);
      next.delete(moodboard.id);
      return next;
    });
  };

  const toggleSelected = (moodboardId: string) => {
    setSelectedMoodboardIds((current) => {
      const next = new Set(current);
      if (next.has(moodboardId)) {
        next.delete(moodboardId);
      } else {
        next.add(moodboardId);
      }
      return next;
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col border-b border-border/70">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border/70 py-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
          <div className="flex items-center gap-4 text-sm font-semibold">
            <button
              type="button"
              className={
                viewFilter === "all"
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }
              onClick={() => setViewFilter("all")}
            >
              {t("moodboards.filters.all")}
            </button>
            <button
              type="button"
              className={
                viewFilter === "selected"
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }
              onClick={() => setViewFilter("selected")}
            >
              {t("moodboards.filters.selected", { count: selectedCount })}
            </button>
          </div>

          <div className="h-5 w-px bg-border" aria-hidden="true" />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex h-9 items-center gap-2 rounded-full px-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted/50"
              >
                {sortLabel}
                <CaretDownIcon className="h-4 w-4 text-muted-foreground" weight="bold" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="bottom" sideOffset={8}>
              {sortOptions.map((option) => (
                <DropdownMenuItem key={option.value} onSelect={() => setSortMode(option.value)}>
                  <span className={option.value === sortMode ? "text-primary" : undefined}>
                    {option.label}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="relative flex h-9 w-56 items-center md:w-64">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground" />
            <Input
              className="h-9 rounded-full border-transparent bg-muted/65 pl-9 pr-3 text-sm shadow-none placeholder:text-muted-foreground focus-visible:border-border focus-visible:bg-background"
              placeholder={t("moodboards.filters.search")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label={t("moodboards.search")}
            />
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          className="h-9 shrink-0 rounded-full px-4"
          onClick={handleCreate}
        >
          <PlusCircleIcon className="h-4 w-4" />
          {t("moodboards.create")}
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-5">
        {isLoading ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            {t("moodboards.loading")}
          </div>
        ) : visibleItems.length > 0 ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
            {visibleItems.map((moodboard) => (
              <MoodboardCard
                key={moodboard.id}
                moodboard={moodboard}
                onEdit={handleOpen}
                onDuplicate={handleDuplicate}
                onDelete={handleDelete}
                selected={selectedMoodboardIds.has(moodboard.id)}
                onToggleSelected={toggleSelected}
              />
            ))}
          </div>
        ) : (
          <div className="flex h-full min-h-80 items-center justify-center">
            <div className="flex w-full max-w-sm flex-col items-center px-6 py-10 text-center">
              <p className="text-sm font-medium text-foreground">{emptyTitle}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{emptyDescription}</p>
              {viewFilter === "all" && !search.trim() ? (
                <Button
                  type="button"
                  className="mt-4 h-9 rounded-full px-4"
                  size="sm"
                  onClick={handleCreate}
                >
                  <PlusIcon className="h-4 w-4" />
                  {t("moodboards.create")}
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
