import { FolderSimpleIcon } from "@phosphor-icons/react";
import type { ProjectFolder } from "@repo/shared";
import type { ReactElement } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { projectFolderOptions } from "@/lib/project-folder-tree";
import { cn } from "@/lib/utils";

export interface ProjectFolderPickerProps {
  folders: readonly ProjectFolder[];
  /** null selects Unfiled. */
  value: string | null;
  onChange: (folderId: string | null) => void;
  disabled?: boolean;
  /** Excludes this folder and its whole subtree (e.g. moving a folder into itself). */
  excludeFolderId?: string;
  className?: string;
}

/**
 * Flat, tree-indented folder options used by project/folder move dialogs.
 * Unfiled is always available first, then every visible folder depth-first.
 */
export function ProjectFolderPicker({
  folders,
  value,
  onChange,
  disabled = false,
  excludeFolderId,
  className,
}: ProjectFolderPickerProps): ReactElement {
  const { t } = useTranslation("projects");
  const options = projectFolderOptions(folders, excludeFolderId);
  return (
    <fieldset
      className={cn(
        "m-0 flex max-h-64 min-w-0 flex-col gap-1 overflow-y-auto border-0 p-0",
        className,
      )}
    >
      <legend className="sr-only">{t("page.chooseFolder")}</legend>
      <Button
        type="button"
        variant={value === null ? "secondary" : "ghost"}
        className="h-9 justify-start px-2 text-sm"
        aria-pressed={value === null}
        disabled={disabled}
        onClick={() => onChange(null)}
      >
        <FolderSimpleIcon className="h-4 w-4" aria-hidden />
        {t("page.unfiled")}
      </Button>
      {options.map(({ folder, depth }) => (
        <Button
          key={folder.id}
          type="button"
          variant={value === folder.id ? "secondary" : "ghost"}
          className="h-9 justify-start px-2 text-sm"
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
          aria-pressed={value === folder.id}
          disabled={disabled}
          onClick={() => onChange(folder.id)}
        >
          <FolderSimpleIcon className="h-4 w-4" aria-hidden />
          <span className="truncate">{folder.name}</span>
        </Button>
      ))}
    </fieldset>
  );
}
