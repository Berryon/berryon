import {
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  FolderIcon,
  UserIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { MentionListThumbnail, mentionListRowClass } from "@/components/canvas/mention-list";
import { cn } from "@/lib/utils";
import type { MentionRow } from "./mention-library-model";

const iconBox = "grid size-6 shrink-0 place-items-center text-muted-foreground";

function RowText({ title, detail }: { title: string; detail?: string | null }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate">{title}</span>
      {detail && <span className="block truncate text-[10px] text-muted-foreground">{detail}</span>}
    </span>
  );
}

export function MentionLibraryRow({
  row,
  id,
  selected,
  disabled,
  onActive,
  onSelect,
}: {
  row: MentionRow;
  id: string;
  selected: boolean;
  disabled: boolean;
  onActive: () => void;
  onSelect: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  let content: ReactNode;
  let label: string | undefined;
  switch (row.kind) {
    case "back":
      label = t("promptEditor.library.backToFolders", { name: row.folder.name });
      content = (
        <>
          <span className={iconBox}>
            <CaretLeftIcon className="size-4" />
          </span>
          <RowText title={row.folder.name} />
        </>
      );
      break;
    case "linked":
      content = (
        <>
          <MentionListThumbnail src={row.reference.media?.url} />
          <RowText title={row.reference.title || t("promptEditor.referenceLabel")} />
        </>
      );
      break;
    case "folder":
      content = (
        <>
          <span className={iconBox}>
            <FolderIcon className="size-4" />
          </span>
          <RowText title={row.folder.name} />
          <CaretRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
        </>
      );
      break;
    case "asset":
      content = (
        <>
          <MentionListThumbnail src={row.asset.part.previewUrl || row.asset.part.media.url} />
          <RowText title={row.asset.part.title} detail={row.path} />
        </>
      );
      break;
    case "subject":
      content = (
        <>
          <MentionListThumbnail src={row.parts[0]?.previewUrl || row.parts[0]?.media.url} />
          <RowText title={row.subject.name} detail={row.subject.description} />
          <UserIcon className="size-3.5 shrink-0 text-muted-foreground" />
        </>
      );
      break;
    case "more":
      content = (
        <>
          <span className={iconBox}>
            <CaretDownIcon className="size-3.5" />
          </span>
          <span className="text-xs text-muted-foreground">
            {t("promptEditor.library.more", { count: row.count })}
          </span>
        </>
      );
      break;
  }
  return (
    <button
      id={id}
      type="button"
      role="option"
      aria-label={label}
      aria-selected={selected}
      tabIndex={-1}
      disabled={disabled}
      className={cn(mentionListRowClass(selected), row.kind === "back" && "font-medium")}
      onPointerMove={onActive}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onSelect}
    >
      {content}
    </button>
  );
}

export function MentionLibraryStatus() {
  const { t } = useTranslation("nodeFlow");
  return (
    <p className="px-3 py-2 text-xs text-muted-foreground" role="status">
      {t("promptEditor.library.empty")}
    </p>
  );
}

export function MentionLibrarySkeleton() {
  return (
    <div aria-hidden="true">
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex items-center gap-2.5 px-2.5 py-1.5">
          <span className="size-6 shrink-0 animate-pulse rounded bg-muted motion-reduce:animate-none" />
          <span className="h-3 w-32 animate-pulse rounded bg-muted motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}
