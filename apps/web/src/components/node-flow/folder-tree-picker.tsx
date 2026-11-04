import { CaretDownIcon, CaretRightIcon, CheckIcon, FolderSimpleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  type AssetFolderLike,
  assetFolderPath,
  buildAssetFolderTree,
} from "@/lib/asset-folder-tree";
import { cn } from "@/lib/utils";

/** Folder expansion and destination selection are independent, keyboard-accessible actions. */
export function FolderTreePicker({
  folders,
  value,
  onChange,
  disabled = false,
  disabledFolderIds,
  unfiledLabel,
}: {
  folders: readonly AssetFolderLike[];
  value: string | null | undefined;
  onChange: (folderId: string | null) => void;
  disabled?: boolean;
  disabledFolderIds?: ReadonlySet<string>;
  unfiledLabel?: string;
}) {
  const { t } = useTranslation("nodeFlow");
  const [expanded, setExpanded] = useState<Set<string>>(
    () =>
      new Set(
        value
          ? assetFolderPath(folders, value)
              .slice(0, -1)
              .map((folder) => folder.id)
          : [],
      ),
  );
  const renderBranches = (branches: ReturnType<typeof buildAssetFolderTree>, depth: number) =>
    branches.map(({ folder, children }) => {
      const isExpanded = expanded.has(folder.id);
      const blocked = disabled || disabledFolderIds?.has(folder.id);
      const path = assetFolderPath(folders, folder.id)
        .map((item) => item.name)
        .join(" / ");
      return (
        <li key={folder.id}>
          <div className="flex min-w-0 items-center" style={{ paddingInlineStart: depth * 16 }}>
            {children.length ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 shrink-0"
                aria-label={t(isExpanded ? "library.collapseFolder" : "library.expandFolder", {
                  name: folder.name,
                })}
                aria-expanded={isExpanded}
                disabled={disabled}
                onClick={() =>
                  setExpanded((previous) => {
                    const next = new Set(previous);
                    if (next.has(folder.id)) next.delete(folder.id);
                    else next.add(folder.id);
                    return next;
                  })
                }
              >
                {isExpanded ? <CaretDownIcon aria-hidden /> : <CaretRightIcon aria-hidden />}
              </Button>
            ) : (
              <span className="w-7 shrink-0" aria-hidden />
            )}
            <Button
              type="button"
              variant="ghost"
              className={cn(
                "h-[42px] min-w-0 flex-1 justify-start gap-2 rounded-xl px-2 text-sm",
                value === folder.id && "bg-accent",
              )}
              title={path}
              aria-label={path}
              aria-pressed={value === folder.id}
              disabled={blocked}
              onClick={() => onChange(folder.id)}
            >
              <FolderSimpleIcon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-left">{folder.name}</span>
              {value === folder.id && <CheckIcon aria-hidden className="size-4 shrink-0" />}
            </Button>
          </div>
          {isExpanded && children.length > 0 && <ul>{renderBranches(children, depth + 1)}</ul>}
        </li>
      );
    });
  return (
    <ul>
      {renderBranches(buildAssetFolderTree(folders), 0)}
      {unfiledLabel !== undefined && (
        <li className="pl-7">
          <Button
            type="button"
            variant="ghost"
            className={cn(
              "h-[42px] w-full justify-start gap-2 rounded-xl px-2 text-sm",
              value === null && "bg-accent",
            )}
            aria-pressed={value === null}
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            <FolderSimpleIcon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            <span className="flex-1 truncate text-left">{unfiledLabel}</span>
            {value === null && <CheckIcon aria-hidden className="size-4 shrink-0" />}
          </Button>
        </li>
      )}
    </ul>
  );
}
