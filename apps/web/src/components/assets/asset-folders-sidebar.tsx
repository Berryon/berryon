import { useAssetFolders, useCreateFolder } from "@/hooks/use-assets";
import { cn } from "@/lib/utils";
import { useAssetStore } from "@/stores/use-asset-store";
import { Folder, FolderOpen, Plus, Trash } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

export function AssetFoldersSidebar() {
  const { t } = useTranslation("assets");
  const { data: folders } = useAssetFolders();
  const createFolder = useCreateFolder();
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState("");

  // Subscribe to individual fields with selectors — NOT destructuring
  const selectedFolder = useAssetStore((s) => s.selectedFolder);
  const showTrash = useAssetStore((s) => s.showTrash);
  const setSelectedFolder = useAssetStore((s) => s.setSelectedFolder);
  const setShowTrash = useAssetStore((s) => s.setShowTrash);

  const handleCreate = () => {
    if (!newName.trim()) return;
    createFolder.mutate(newName.trim(), {
      onSuccess: () => {
        setNewName("");
        setIsCreating(false);
      },
    });
  };

  const itemClass = (active: boolean) =>
    cn(
      "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
      active
        ? "bg-background text-foreground font-medium"
        : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
    );

  const sectionLabelClass =
    "text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground px-2 pb-1.5";

  return (
    <div className="flex flex-col gap-0.5">
      {/* Zone 1: All Assets — top, no label */}
      <button
        type="button"
        className={itemClass(!showTrash && selectedFolder === null)}
        onClick={() => {
          setSelectedFolder(null);
          setShowTrash(false);
        }}
      >
        <FolderOpen className="h-4 w-4 shrink-0" />
        <span className="flex-1 truncate text-left">{t("folders.allAssets")}</span>
      </button>

      {/* Small gap before folders section */}
      <div className="h-2" />

      {/* Zone 2: My Folders — section label + folder list + new folder button */}
      <div className={sectionLabelClass}>{t("folders.title")}</div>

      {/* TODO: folder counts would be a future enhancement — the current /assets/folders/list
          endpoint does not return per-folder asset counts. */}
      {folders?.map((folder) => (
        <button
          key={folder.id}
          type="button"
          className={itemClass(!showTrash && selectedFolder === folder.id)}
          onClick={() => {
            setSelectedFolder(folder.id);
            setShowTrash(false);
          }}
        >
          <Folder className="h-4 w-4 shrink-0" />
          <span className="flex-1 truncate text-left">{folder.name}</span>
        </button>
      ))}

      {isCreating ? (
        <div className="px-1 pt-1">
          <input
            // biome-ignore lint/a11y/noAutofocus: intentional focus on folder name input when creating
            autoFocus
            className="w-full rounded-md border border-input bg-background px-2 py-1 text-sm"
            placeholder={t("folders.newFolderPlaceholder")}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCreate();
              if (e.key === "Escape") setIsCreating(false);
            }}
            onBlur={() => {
              if (!newName.trim()) setIsCreating(false);
            }}
          />
        </div>
      ) : (
        <button
          type="button"
          className="mt-1 flex w-full items-center gap-1.5 rounded-md border border-dashed border-border px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
          onClick={() => setIsCreating(true)}
        >
          <Plus className="h-3 w-3" />
          {t("dialog.newFolder")}
        </button>
      )}

      {/* Zone 3: Divider + Trash at the bottom */}
      <div className="my-2 h-px bg-border/70" />

      <button type="button" className={itemClass(showTrash)} onClick={() => setShowTrash(true)}>
        <Trash className="h-4 w-4 shrink-0" />
        <span className="flex-1 truncate text-left">{t("folders.trash")}</span>
      </button>
    </div>
  );
}
