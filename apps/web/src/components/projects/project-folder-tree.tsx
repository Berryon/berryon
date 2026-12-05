import {
  CaretDownIcon,
  CaretRightIcon,
  DotsThreeIcon,
  FolderSimpleIcon,
  PlusIcon,
  SquaresFourIcon,
} from "@phosphor-icons/react";
import type { ProjectFolder } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { buildProjectFolderTree, type ProjectFolderNode } from "@/lib/project-folder-tree";
import { cn } from "@/lib/utils";

export type ProjectFolderTreeAction = "new-subfolder" | "rename" | "delete";

export interface ProjectFolderTreeProps {
  folders: readonly ProjectFolder[];
  /** undefined = all projects, null = unfiled, uuid = that folder. */
  selectedFolderId: string | null | undefined;
  expandedFolderIds: readonly string[];
  isLoading: boolean;
  isError: boolean;
  disabled?: boolean;
  onRetry: () => void;
  onSelect: (folderId: string | null | undefined) => void;
  onToggleExpanded: (folderId: string) => void;
  onAction: (action: ProjectFolderTreeAction, folder: ProjectFolder) => void;
  onNewFolder: (parentId: string | null) => void;
}

const ROW_CLASS = "h-8 min-w-0 flex-1 justify-start gap-2 px-2 text-sm";

export function ProjectFolderTree({
  folders,
  selectedFolderId,
  expandedFolderIds,
  isLoading,
  isError,
  disabled = false,
  onRetry,
  onSelect,
  onToggleExpanded,
  onAction,
  onNewFolder,
}: ProjectFolderTreeProps) {
  const { t } = useTranslation(["projects", "common"]);
  const tree = buildProjectFolderTree(folders);
  const expanded = new Set(expandedFolderIds);
  return (
    <nav
      aria-label={t("page.foldersTitle")}
      className="rounded-2xl border border-white/10 bg-white/2 p-2"
    >
      <div className="flex items-center justify-between gap-2 px-2 py-1">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t("page.foldersTitle")}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          disabled={disabled}
          aria-label={t("page.newFolder")}
          onClick={() => onNewFolder(null)}
        >
          <PlusIcon className="h-4 w-4" aria-hidden />
        </Button>
      </div>
      <div className="mt-1 flex flex-col gap-0.5">
        <Button
          type="button"
          variant="ghost"
          className={cn(ROW_CLASS, selectedFolderId === undefined && "bg-accent")}
          aria-pressed={selectedFolderId === undefined}
          onClick={() => onSelect(undefined)}
        >
          <SquaresFourIcon className="h-4 w-4 shrink-0" aria-hidden />
          <span className="truncate">{t("page.allProjects")}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={cn(ROW_CLASS, selectedFolderId === null && "bg-accent")}
          aria-pressed={selectedFolderId === null}
          onClick={() => onSelect(null)}
        >
          <FolderSimpleIcon className="h-4 w-4 shrink-0" aria-hidden />
          <span className="truncate">{t("page.unfiled")}</span>
        </Button>
        {isLoading && (
          <p className="px-2 py-1 text-xs text-muted-foreground" role="status">
            {t("common:status.loading")}
          </p>
        )}
        {isError && (
          <div className="flex flex-wrap items-center gap-2 px-2 py-1 text-xs text-destructive">
            <span role="alert">{t("page.folderLoadFailed")}</span>
            <Button type="button" variant="ghost" size="sm" onClick={onRetry}>
              {t("page.retry")}
            </Button>
          </div>
        )}
        {!isLoading && !isError && folders.length === 0 && (
          <p className="px-2 py-1 text-xs text-muted-foreground">{t("page.noFolders")}</p>
        )}
        {isError ? null : (
          <FolderLevel
            nodes={tree}
            expanded={expanded}
            selectedFolderId={selectedFolderId}
            disabled={disabled}
            onSelect={onSelect}
            onToggleExpanded={onToggleExpanded}
            onAction={onAction}
          />
        )}
      </div>
    </nav>
  );
}

function FolderLevel({
  nodes,
  expanded,
  selectedFolderId,
  disabled,
  onSelect,
  onToggleExpanded,
  onAction,
}: {
  nodes: readonly ProjectFolderNode[];
  expanded: ReadonlySet<string>;
  selectedFolderId: string | null | undefined;
  disabled: boolean;
  onSelect: (folderId: string | null | undefined) => void;
  onToggleExpanded: (folderId: string) => void;
  onAction: (action: ProjectFolderTreeAction, folder: ProjectFolder) => void;
}) {
  return (
    <>
      {nodes.map((node) => (
        <FolderRow
          key={node.folder.id}
          node={node}
          expanded={expanded}
          selectedFolderId={selectedFolderId}
          disabled={disabled}
          onSelect={onSelect}
          onToggleExpanded={onToggleExpanded}
          onAction={onAction}
        />
      ))}
    </>
  );
}

function FolderRow({
  node,
  expanded,
  selectedFolderId,
  disabled,
  onSelect,
  onToggleExpanded,
  onAction,
}: {
  node: ProjectFolderNode;
  expanded: ReadonlySet<string>;
  selectedFolderId: string | null | undefined;
  disabled: boolean;
  onSelect: (folderId: string | null | undefined) => void;
  onToggleExpanded: (folderId: string) => void;
  onAction: (action: ProjectFolderTreeAction, folder: ProjectFolder) => void;
}) {
  const { t } = useTranslation("projects");
  const { folder } = node;
  const hasChildren = node.children.length > 0;
  const isExpanded = expanded.has(folder.id);
  const isSelected = selectedFolderId === folder.id;
  return (
    <>
      <div className="flex items-center gap-0.5" style={{ paddingLeft: `${node.depth * 12}px` }}>
        {hasChildren ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 shrink-0"
            aria-label={t(isExpanded ? "page.collapseFolder" : "page.expandFolder", {
              name: folder.name,
            })}
            aria-expanded={isExpanded}
            onClick={() => onToggleExpanded(folder.id)}
          >
            {isExpanded ? (
              <CaretDownIcon className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <CaretRightIcon className="h-3.5 w-3.5" aria-hidden />
            )}
          </Button>
        ) : (
          <span className="h-6 w-6 shrink-0" aria-hidden />
        )}
        <Button
          type="button"
          variant="ghost"
          className={cn(ROW_CLASS, isSelected && "bg-accent")}
          aria-pressed={isSelected}
          onClick={() => onSelect(folder.id)}
        >
          <FolderSimpleIcon className="h-4 w-4 shrink-0" aria-hidden />
          <span className="truncate">{folder.name}</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
              disabled={disabled}
              aria-label={t("page.folderActions", { name: folder.name })}
            >
              <DotsThreeIcon className="h-4 w-4" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onAction("new-subfolder", folder)}>
              {t("page.newFolder")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAction("rename", folder)}>
              {t("page.renameFolder")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onSelect={() => onAction("delete", folder)}
            >
              {t("page.deleteFolderTitle")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {hasChildren && isExpanded && (
        <FolderLevel
          nodes={node.children}
          expanded={expanded}
          selectedFolderId={selectedFolderId}
          disabled={disabled}
          onSelect={onSelect}
          onToggleExpanded={onToggleExpanded}
          onAction={onAction}
        />
      )}
    </>
  );
}
