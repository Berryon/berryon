import { useAssetFolders, useCreateFolder } from "@/hooks/use-assets";
import { cn } from "@/lib/utils";
import { useAssetStore } from "@/stores/use-asset-store";
import { Folder, FolderPlus, Trash } from "@phosphor-icons/react";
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
      "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
      active ? "bg-background text-foreground" : "text-muted-foreground hover:text-foreground",
    );

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        className={itemClass(!showTrash && selectedFolder === null)}
        onClick={() => {
          setSelectedFolder(null);
          setShowTrash(false);
        }}
      >
        <Folder className="h-4 w-4" />
        {t("folders.all")}
      </button>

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
          <Folder className="h-4 w-4" />
          <span className="truncate">{folder.name}</span>
        </button>
      ))}

      <div className="my-1.5 h-px bg-border/70" />

      <button type="button" className={itemClass(showTrash)} onClick={() => setShowTrash(true)}>
        <Trash className="h-4 w-4" />
        {t("folders.trash")}
      </button>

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
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground hover:text-foreground"
          onClick={() => setIsCreating(true)}
        >
          <FolderPlus className="h-4 w-4" />
          {t("dialog.newFolder")}
        </button>
      )}
    </div>
  );
}
