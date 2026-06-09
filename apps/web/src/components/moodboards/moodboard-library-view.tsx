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
    <div className="flex min-h-0 flex-1 flex-col border-b border-border/70">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/70 px-5 py-3">
        <Input
          className="h-10 flex-1 rounded-full bg-background px-4 text-sm"
          placeholder={t("moodboards.search")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Button
          type="button"
          size="sm"
          className="h-10 shrink-0 rounded-full px-4"
          onClick={handleCreate}
        >
          <PlusIcon className="h-4 w-4" />
          {t("moodboards.create")}
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        {isLoading ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            {t("moodboards.loading")}
          </div>
        ) : items.length > 0 ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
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
            <div className="flex w-full max-w-sm flex-col items-center px-6 py-10 text-center">
              <p className="text-sm font-medium text-foreground">{t("moodboards.empty.title")}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {t("moodboards.empty.description")}
              </p>
              <Button
                type="button"
                className="mt-4 h-9 rounded-full px-4"
                size="sm"
                onClick={handleCreate}
              >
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
