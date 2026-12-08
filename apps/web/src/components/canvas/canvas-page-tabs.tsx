import { PlusIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type Editor, PageRecordType, type TLPageId, useMaybeEditor, useValue } from "tldraw";
import { requestCanvasSave } from "@/lib/canvas-events";
import { cn } from "@/lib/utils";

function PageTab({
  editor,
  pageId,
  name,
  active,
  canDelete,
}: {
  editor: Editor;
  pageId: TLPageId;
  name: string;
  active: boolean;
  canDelete: boolean;
}) {
  const { t } = useTranslation("canvas");
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(name);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!renaming) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [renaming]);

  const commit = (save: boolean) => {
    setRenaming(false);
    const next = draft.trim();
    if (!save || !next || next === name) return;
    editor.markHistoryStoppingPoint();
    editor.updatePage({ id: pageId, name: next });
    requestCanvasSave();
  };

  if (renaming) {
    return (
      <input
        ref={inputRef}
        value={draft}
        maxLength={60}
        aria-label={t("workspaceDrawers.pages.rename")}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => commit(true)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") commit(true);
          if (event.key === "Escape") commit(false);
        }}
        className="h-7 w-28 rounded-full border border-ring/60 bg-background/70 px-3 text-[12px] text-foreground outline-hidden"
      />
    );
  }

  return (
    <div
      className={cn(
        "group/page flex h-7 max-w-36 items-center rounded-full transition-colors",
        active ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60",
      )}
    >
      <button
        type="button"
        role="tab"
        aria-selected={active}
        title={name}
        onClick={() => {
          if (!active) editor.setCurrentPage(pageId);
        }}
        onDoubleClick={() => {
          setDraft(name);
          setRenaming(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "F2") {
            event.preventDefault();
            setDraft(name);
            setRenaming(true);
          }
        }}
        className={cn(
          "min-w-0 truncate rounded-full py-1 pl-3 text-[12px] font-medium focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring",
          canDelete ? "pr-1" : "pr-3",
          !active && "hover:text-foreground",
        )}
      >
        {name}
      </button>
      {canDelete ? (
        <button
          type="button"
          aria-label={`${t("workspaceDrawers.pages.delete")}: ${name}`}
          title={t("workspaceDrawers.pages.delete")}
          onClick={() => {
            editor.markHistoryStoppingPoint();
            editor.deletePage(pageId);
            requestCanvasSave();
          }}
          className="mr-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full opacity-0 transition-opacity group-hover/page:opacity-100 hover:bg-background/60 focus-visible:opacity-100 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
        >
          <XIcon className="h-3 w-3" weight="bold" />
        </button>
      ) : null}
    </div>
  );
}

/**
 * Page switcher pills beside the project menu, backed by tldraw's native pages. Renders
 * nothing outside a tldraw editor (e.g. the Agent panel lab).
 */
export function CanvasPageTabs() {
  const editor = useMaybeEditor();
  const { t } = useTranslation("canvas");
  const pages = useValue("pages", () => editor?.getPages() ?? [], [editor]);
  const currentPageId = useValue("current page", () => editor?.getCurrentPageId() ?? null, [
    editor,
  ]);
  const isReadonly = useValue("readonly", () => editor?.getIsReadonly() ?? true, [editor]);
  if (!editor || isReadonly) return null;

  const addPage = () => {
    const id = PageRecordType.createId();
    editor.markHistoryStoppingPoint();
    editor.createPage({
      id,
      name: t("workspaceDrawers.pages.defaultName", { index: pages.length + 1 }),
    });
    if (editor.getPage(id)) editor.setCurrentPage(id);
    requestCanvasSave();
  };

  return (
    <nav
      aria-label={t("workspaceDrawers.pages.label")}
      className="flex h-9 min-w-0 items-center gap-0.5 rounded-full border border-border/80 bg-popover/75 px-1 backdrop-blur-md"
    >
      <div role="tablist" className="flex min-w-0 items-center gap-0.5 overflow-x-auto">
        {pages.map((page) => (
          <PageTab
            key={page.id}
            editor={editor}
            pageId={page.id}
            name={page.name}
            active={page.id === currentPageId}
            canDelete={pages.length > 1}
          />
        ))}
      </div>
      <button
        type="button"
        aria-label={t("workspaceDrawers.pages.add")}
        title={t("workspaceDrawers.pages.add")}
        onClick={addPage}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
      >
        <PlusIcon className="h-3.5 w-3.5" />
      </button>
    </nav>
  );
}
