import { DotsThreeIcon, FolderSimpleIcon } from "@phosphor-icons/react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  type AssetFolderBranch,
  type AssetFolderLike,
  buildAssetFolderTree,
} from "@/lib/asset-folder-tree";
import { isComposingKey } from "@/lib/ime-keyboard";
import type { LibraryFolderAction } from "./library-folder-actions";
import type { createLibraryFolderRename } from "./library-folder-rename";

interface FolderTreeProps {
  folders: readonly AssetFolderLike[];
  expanded: string[];
  setExpanded: Dispatch<SetStateAction<string[]>>;
  blocked: boolean;
  disabled: boolean;
  creatingParentId: string | null | undefined;
  createInput: ReactNode;
  rename: ReturnType<typeof createLibraryFolderRename>;
  onCreate: (parentId: string | null) => void;
  onRename: (folder: AssetFolderLike) => void;
  onMove: (folder: AssetFolderLike) => void;
  onAction: (action: LibraryFolderAction, folder: AssetFolderLike) => void;
  mutationRecovery: boolean;
  renderItems: (folderId: string | null) => ReactNode;
}

export function LibraryFolderTree(props: FolderTreeProps) {
  const { t } = useTranslation("nodeFlow");
  const branches = buildAssetFolderTree(props.folders);
  branches.push({ folder: { id: "unfiled", name: t("library.unfiled") }, children: [] });
  return <FolderLevel {...props} branches={branches} />;
}

function FolderLevel({ branches, ...props }: FolderTreeProps & { branches: AssetFolderBranch[] }) {
  const { t } = useTranslation("nodeFlow");
  const renameState = props.rename.snapshot();
  const levelIds = new Set(branches.map(({ folder }) => folder.id));
  return (
    <Accordion
      type="multiple"
      value={props.expanded.filter((id) => levelIds.has(id))}
      onValueChange={(next) =>
        props.setExpanded((previous) => [...previous.filter((id) => !levelIds.has(id)), ...next])
      }
    >
      {branches.map(({ folder, children }) => (
        <AccordionItem key={folder.id} value={folder.id} className="border-none">
          <div className="flex min-w-0 items-center gap-1 [&>h3]:min-w-0 [&>h3]:flex-1">
            {renameState.folder?.id === folder.id ? (
              <Input
                autoFocus
                className="h-8 text-xs"
                aria-label={t("library.renameFolder")}
                aria-invalid={!renameState.name.trim() || renameState.failed}
                value={renameState.name}
                maxLength={100}
                disabled={renameState.pending || props.disabled}
                onChange={(event) => props.rename.change(event.target.value)}
                onKeyDown={(event) => {
                  if (isComposingKey(event.nativeEvent)) return;
                  if (event.key === "Enter") {
                    event.preventDefault();
                    event.stopPropagation();
                    void props.rename.submit();
                  }
                  if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    props.rename.cancel();
                  }
                }}
                onBlur={() => {
                  if (!props.rename.snapshot().pending) props.rename.cancel();
                }}
              />
            ) : (
              <AccordionTrigger
                className="w-full gap-1 rounded-lg px-2 py-2 text-xs hover:bg-accent hover:no-underline [&>span]:flex [&>span]:min-w-0 [&>span]:items-center [&>span]:gap-2 [&>span]:truncate [&>span>svg]:size-4 [&>span>svg]:shrink-0"
                disabled={props.blocked}
                aria-label={t(
                  props.expanded.includes(folder.id)
                    ? "library.collapseFolder"
                    : "library.expandFolder",
                  { name: folder.name },
                )}
              >
                <span>
                  <FolderSimpleIcon />
                  {folder.name}
                </span>
              </AccordionTrigger>
            )}
            {folder.id !== "unfiled" && (
              <DropdownMenu handoffScope={folder.id}>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    disabled={props.blocked}
                    aria-label={t("library.folderActions", { name: folder.name })}
                  >
                    <DotsThreeIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  onCloseAutoFocus={(event) => {
                    if (
                      props.rename.snapshot().folder?.id === folder.id ||
                      props.creatingParentId === folder.id
                    )
                      event.preventDefault();
                  }}
                >
                  <DropdownMenuItem onSelectAfterClose={() => props.onCreate(folder.id)}>
                    {t("library.newFolder")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelectAfterClose={() => props.onRename(folder)}>
                    {t("library.renameFolder")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelectAfterClose={() => props.onMove(folder)}>
                    {t("library.actions.move")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={props.mutationRecovery}
                    onSelectAfterClose={() => props.onAction("copy", folder)}
                  >
                    {t("library.actions.duplicate")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelectAfterClose={() => props.onAction("download", folder)}>
                    {t("library.actions.download")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={props.mutationRecovery}
                    onSelectAfterClose={() => props.onAction("delete", folder)}
                  >
                    {t("library.actions.delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          {renameState.folder?.id === folder.id && renameState.failed && (
            <p className="py-2 text-xs text-destructive" role="alert">
              {t("library.folderRenameFailed")}
            </p>
          )}
          <AccordionContent className="pl-2">
            {props.creatingParentId === folder.id && props.createInput}
            {children.length > 0 && <FolderLevel {...props} branches={children} />}
            {props.renderItems(folder.id === "unfiled" ? null : folder.id)}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
