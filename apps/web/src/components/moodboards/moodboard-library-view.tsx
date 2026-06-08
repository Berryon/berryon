import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useDeleteMoodboard,
  useDuplicateMoodboard,
  useMoodboardList,
} from "@/hooks/use-moodboards";
import { PlusIcon } from "@phosphor-icons/react";
import type { MoodboardSummary } from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MoodboardCard } from "./moodboard-card";
import { MoodboardEditorDialog } from "./moodboard-editor-dialog";

export function MoodboardLibraryView() {
  const { t } = useTranslation("assets");
  const [search, setSearch] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingMoodboard, setEditingMoodboard] = useState<MoodboardSummary | null>(null);
  const { data, isLoading } = useMoodboardList({ search });
  const deleteMoodboard = useDeleteMoodboard();
  const duplicateMoodboard = useDuplicateMoodboard();
  const items = data?.items ?? [];

  const handleCreate = () => {
    setEditingMoodboard(null);
    setEditorOpen(true);
  };

  const handleEdit = (moodboard: MoodboardSummary) => {
    setEditingMoodboard(moodboard);
    setEditorOpen(true);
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
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-2.5">
        <Input
          className="h-9 max-w-sm rounded-md bg-background px-3 text-sm"
          placeholder={t("moodboards.search")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Button type="button" size="sm" onClick={handleCreate}>
          <PlusIcon className="h-4 w-4" />
          {t("moodboards.create")}
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            {t("moodboards.loading")}
          </div>
        ) : items.length > 0 ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
            {items.map((moodboard) => (
              <MoodboardCard
                key={moodboard.id}
                moodboard={moodboard}
                onEdit={handleEdit}
                onDuplicate={handleDuplicate}
                onDelete={handleDelete}
              />
            ))}
          </div>
        ) : (
          <div className="flex h-full min-h-80 items-center justify-center">
            <div className="flex w-full max-w-sm flex-col items-center rounded-lg border border-dashed border-border px-6 py-10 text-center">
              <p className="text-sm font-medium text-foreground">{t("moodboards.empty.title")}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {t("moodboards.empty.description")}
              </p>
              <Button type="button" className="mt-4" size="sm" onClick={handleCreate}>
                <PlusIcon className="h-4 w-4" />
                {t("moodboards.create")}
              </Button>
            </div>
          </div>
        )}
      </div>

      <MoodboardEditorDialog
        open={editorOpen}
        moodboard={editingMoodboard}
        onClose={() => setEditorOpen(false)}
      />
    </div>
  );
}
