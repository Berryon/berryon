import { PlusIcon } from "@phosphor-icons/react";
import {
  Fragment,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { type MentionSubjectPart, normalizeMentionSubjectCreateName } from "@/lib/mention-subject";
import { NODE_FLOW_MENTION_SHORTCUT_LIMIT } from "@/lib/node-flow-mention-shortcut";
import type { NodeFlowReference } from "@/lib/node-flow-references";
import { FlowIcon } from "./flow-icons";
import { isComposingKey } from "./ime-keyboard";
import { MentionLibraryRow, MentionLibrarySkeleton, MentionLibraryStatus } from "./mention-library";
import {
  collapseMentionRows,
  filterMentionReferences,
  type MentionFolder,
  type NodeFlowMentionSelection as MentionLibrarySelection,
  type MentionRow,
  mentionAssetFolderPath,
  mentionChildFolders,
  mentionParentFolder,
  mentionRootFolders,
  mentionSubjectRows,
  mentionUnfiledLabel,
} from "./mention-library-model";
import { useMentionAssets } from "./use-mention-assets";
import { useMentionSubjects } from "./use-mention-subjects";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./mention-picker.css";

/** A subject mention expands to several asset chips in one insertion (AS11). */
export interface NodeFlowMentionSubjectSelection {
  type: "subject";
  subjectId: string;
  title: string;
  parts: MentionSubjectPart[];
}

export type NodeFlowMentionSelection = MentionLibrarySelection | NodeFlowMentionSubjectSelection;

interface MentionPickerProps {
  open: boolean;
  anchorRect: DOMRect | null;
  externalQuery?: string;
  actionsRef?: RefObject<{ onKeyDown: (event: KeyboardEvent) => boolean } | null>;
  references: readonly NodeFlowReference[];
  disabled?: boolean;
  onSelect: (selection: NodeFlowMentionSelection) => void;
  onClose: (reason: "escape" | "outside") => void;
  /** Creates a subject from the typed @ query instead of selecting an existing row. */
  onCreateSubject?: (name: string) => void;
}

interface MentionGroup {
  id: "linked" | "subjects" | "library" | "folder";
  rows: MentionRow[];
}

const MENTION_GROUP_HEADINGS = {
  linked: "promptEditor.linkedReferences",
  subjects: "library.subjects",
  library: "promptEditor.library.personal",
  folder: "promptEditor.library.personal",
} as const satisfies Record<MentionGroup["id"], string>;

function rowKey(row: MentionRow) {
  switch (row.kind) {
    case "linked":
      return `linked:${row.reference.nodeId}`;
    case "subject":
      return `subject:${row.subject.id}`;
    case "asset":
      return `asset:${row.asset.part.assetId}`;
    case "folder":
    case "back":
      return `${row.kind}:${row.folder.id}`;
    case "more":
      return `more:${row.section}`;
  }
}

export function NodeFlowMentionPicker({
  open,
  anchorRect,
  externalQuery,
  actionsRef,
  references,
  disabled = false,
  onSelect,
  onClose,
  onCreateSubject,
}: MentionPickerProps) {
  const { t } = useTranslation("nodeFlow");
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const blurFrame = useRef<number | null>(null);
  const live = useRef({ open, disabled, onClose });
  live.current = { open, disabled, onClose };
  const scroll = useRef<HTMLDivElement>(null);
  const keyboardSelection = useRef(false);
  const pendingFolder = useRef<string | null | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [folder, setFolder] = useState<MentionFolder | null>(null);
  const [expandedLinked, setExpandedLinked] = useState(false);
  const [expandedLibrary, setExpandedLibrary] = useState(false);
  const [active, setActive] = useState(0);
  const [fades, setFades] = useState({ top: false, bottom: false });
  const normalized = query.trim();
  const createName = normalizeMentionSubjectCreateName(query);
  const library = useMentionAssets({
    open: open && !disabled,
    query,
    folderId: folder?.id,
  });
  const subjectLibrary = useMentionSubjects({ open: open && !disabled, query });
  const inFolder = Boolean(folder && !normalized);
  const linked = filterMentionReferences(references, query);
  const folders = library.folders;
  const unfiledLabel = mentionUnfiledLabel(
    folders,
    t("promptEditor.library.unfiled"),
    t("promptEditor.library.unfiledAssets"),
  );
  const rootFolders = mentionRootFolders(folders, library.canBrowseFolders, unfiledLabel);
  const childFolders = inFolder && folder ? mentionChildFolders(folders, folder.id) : [];
  const linkedRows = collapseMentionRows(
    linked.map((reference) => ({ kind: "linked", reference })),
    "linked",
    expandedLinked,
  );
  const subjectRows: MentionRow[] = inFolder
    ? []
    : mentionSubjectRows(subjectLibrary.subjects, query);
  const assetRows: MentionRow[] = library.items.map((asset) => {
    const path = inFolder
      ? undefined
      : mentionAssetFolderPath(asset.folderId, folders, unfiledLabel);
    return { kind: "asset", asset, ...(path ? { path } : {}) };
  });
  let groups: MentionGroup[];
  if (inFolder && folder) {
    const displayedFolder = folder.id === null ? { ...folder, name: unfiledLabel } : folder;
    groups = [
      {
        id: "folder",
        rows: [
          { kind: "back", folder: displayedFolder },
          ...childFolders.map((child): MentionRow => ({ kind: "folder", folder: child })),
          ...assetRows,
        ],
      },
    ];
  } else {
    const libraryRows: MentionRow[] = normalized
      ? assetRows
      : rootFolders.map((item) => ({ kind: "folder", folder: item }));
    groups = [];
    if (linkedRows.length) groups.push({ id: "linked", rows: linkedRows });
    if (subjectRows.length) groups.push({ id: "subjects", rows: subjectRows });
    if (libraryRows.length || library.loading) {
      groups.push({
        id: "library",
        rows: collapseMentionRows(libraryRows, "library", expandedLibrary),
      });
    }
  }
  const loading = library.loading !== null;
  const resultCount =
    normalized || inFolder ? assetRows.length + childFolders.length : rootFolders.length;
  const emptyResults = !inFolder && !loading && groups.length === 0;
  const rows = groups.flatMap((group) => group.rows);
  const activeIndex = Math.min(active, Math.max(0, rows.length - 1));
  const virtualAnchor = useRef({ getBoundingClientRect: () => anchorRect ?? new DOMRect() });
  virtualAnchor.current.getBoundingClientRect = () => anchorRect ?? new DOMRect();

  useLayoutEffect(() => {
    const cancelBlurFrame = () => {
      if (blurFrame.current !== null) cancelAnimationFrame(blurFrame.current);
      blurFrame.current = null;
    };
    if (!open || disabled) cancelBlurFrame();
    return cancelBlurFrame;
  }, [open, disabled]);

  useEffect(() => {
    if (!open) {
      setSearchFocused(false);
      return;
    }
    setQuery("");
    setFolder(null);
    setExpandedLinked(false);
    setExpandedLibrary(false);
    setActive(0);
    pendingFolder.current = undefined;
  }, [open]);

  useEffect(() => {
    if (!open || searchFocused || externalQuery === undefined) return;
    setQuery(externalQuery);
    setFolder(null);
    pendingFolder.current = undefined;
    setExpandedLinked(false);
    setExpandedLibrary(false);
    setActive(0);
    scroll.current?.scrollTo({ top: 0 });
  }, [externalQuery, open, searchFocused]);

  const updateFades = useCallback(() => {
    const element = scroll.current;
    if (!element) return;
    const top = element.scrollTop > 1;
    const bottom = element.scrollTop + element.clientHeight < element.scrollHeight - 1;
    setFades((previous) =>
      previous.top === top && previous.bottom === bottom ? previous : { top, bottom },
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    // Source Bm recomputes after rows/loading/expansion changes, using a 1px threshold.
    void rows.length;
    void loading;
    updateFades();
    const element = scroll.current;
    if (!element) return;
    const observer = new ResizeObserver(updateFades);
    observer.observe(element);
    return () => observer.disconnect();
  }, [open, rows.length, loading, updateFades]);

  useEffect(() => {
    if (open && keyboardSelection.current) {
      document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
      keyboardSelection.current = false;
    }
  }, [open, listId, activeIndex]);

  useEffect(() => {
    if (folder && pendingFolder.current === folder.id && !loading) {
      if (resultCount) setActive(1);
      pendingFolder.current = undefined;
    }
  }, [folder, loading, resultCount]);

  const goBack = () => {
    pendingFolder.current = undefined;
    setFolder(folder ? mentionParentFolder(folders, folder.id) : null);
    setActive(0);
    scroll.current?.scrollTo({ top: 0 });
  };
  const selectRow = (row: MentionRow | undefined) => {
    if (!row || disabled) return;
    switch (row.kind) {
      case "linked":
        onSelect(row.reference);
        break;
      case "subject":
        onSelect({
          type: "subject",
          subjectId: row.subject.id,
          title: row.subject.name,
          parts: row.parts,
        });
        break;
      case "asset":
        onSelect(row.asset.part);
        break;
      case "folder":
        pendingFolder.current = row.folder.id;
        setFolder(row.folder);
        setActive(0);
        scroll.current?.scrollTo({ top: 0 });
        break;
      case "back":
        goBack();
        break;
      case "more":
        if (row.section === "linked") setExpandedLinked(true);
        else setExpandedLibrary(true);
        break;
    }
  };

  const handleNavigationKey = (event: { key: string; preventDefault: () => void }) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (rows.length === 0) return false;
      event.preventDefault();
      keyboardSelection.current = true;
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setActive((activeIndex + direction + rows.length) % rows.length);
      return true;
    }
    if (event.key === "Enter" || event.key === "Tab") {
      if (rows.length === 0 || !rows[activeIndex]) return false;
      event.preventDefault();
      selectRow(rows[activeIndex]);
      return true;
    }
    return false;
  };
  if (actionsRef) {
    actionsRef.current = open && !disabled ? { onKeyDown: handleNavigationKey } : null;
  }

  let index = 0;
  return (
    <Popover open={open && !disabled} onOpenChange={(next) => !next && onClose("outside")}>
      <PopoverAnchor virtualRef={virtualAnchor} />
      <PopoverContent
        ref={nodeFlowWheelGuard}
        className="nf-mention-picker nodrag nopan nowheel"
        align="start"
        side="bottom"
        sideOffset={10}
        collisionPadding={8}
        onKeyDown={(event) => event.stopPropagation()}
        onInteractOutside={(event) => {
          if (event.target instanceof Element && event.target.closest(".nf-prompt-editor")) {
            event.preventDefault();
          }
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          if (isComposingKey(event)) return;
          if (inFolder) goBack();
          else onClose("escape");
        }}
      >
        <div className="nf-mention-search">
          <FlowIcon name="node-search" />
          <Input
            ref={input}
            className="nf-mention-search-input"
            role="combobox"
            aria-label={t("promptEditor.search")}
            placeholder={t("promptEditor.search")}
            aria-expanded={open}
            aria-controls={emptyResults ? undefined : listId}
            aria-autocomplete="list"
            aria-activedescendant={rows.length ? `${listId}-${activeIndex}` : undefined}
            value={query}
            maxLength={255}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            onFocus={() => setSearchFocused(true)}
            onBlur={(event) => {
              setSearchFocused(false);
              if (blurFrame.current !== null) cancelAnimationFrame(blurFrame.current);
              blurFrame.current = null;
              if (!live.current.open || live.current.disabled) return;
              const related = event.relatedTarget;
              const inPicker =
                related instanceof Element && Boolean(related.closest(".nf-mention-picker"));
              const inEditor =
                related instanceof Element && Boolean(related.closest(".nf-prompt-editor"));
              blurFrame.current = requestAnimationFrame(() => {
                blurFrame.current = null;
                if (!live.current.open || live.current.disabled) return;
                if (inPicker) input.current?.focus();
                else if (!inEditor) live.current.onClose("outside");
              });
            }}
            onChange={(event) => {
              setQuery(event.target.value);
              setFolder(null);
              pendingFolder.current = undefined;
              setExpandedLinked(false);
              setExpandedLibrary(false);
              setActive(0);
              scroll.current?.scrollTo({ top: 0 });
            }}
            onKeyDown={(event) => {
              if (event.defaultPrevented || isComposingKey(event.nativeEvent)) return;
              handleNavigationKey(event);
            }}
          />
        </div>
        {onCreateSubject && createName && !disabled ? (
          <div className="nf-mention-create">
            <button
              type="button"
              className="nf-mention-create-button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onClose("outside");
                onCreateSubject(createName);
              }}
            >
              <PlusIcon aria-hidden />
              <span>{t("promptEditor.createSubject", { name: createName })}</span>
            </button>
          </div>
        ) : null}
        {emptyResults ? (
          <MentionLibraryStatus />
        ) : (
          <div className="nf-mention-scroll-frame">
            <div
              aria-hidden
              className="nf-mention-fade nf-mention-fade-top"
              data-visible={fades.top}
            />
            <div
              aria-hidden
              className="nf-mention-fade nf-mention-fade-bottom"
              data-visible={fades.bottom}
            />
            <div
              ref={scroll}
              className="nf-mention-scroll"
              data-folder={inFolder}
              id={listId}
              role="listbox"
              aria-label={t("promptEditor.library.label")}
              aria-busy={loading}
              onScroll={updateFades}
            >
              {groups.map((group, groupIndex) => (
                <Fragment key={group.id}>
                  {groupIndex > 0 && <div className="nf-mention-divider" />}
                  <div className="nf-mention-linked">
                    {group.id !== "folder" && group.rows.length > 0 && (
                      <div className="nf-mention-group-heading">
                        <span>{t(MENTION_GROUP_HEADINGS[group.id])}</span>
                        {group.id === "linked" && <span>{t("promptEditor.linkedHint")}</span>}
                      </div>
                    )}
                    {group.rows.map((row) => {
                      const rowIndex = index++;
                      return (
                        <Fragment key={rowKey(row)}>
                          <MentionLibraryRow
                            row={row}
                            id={`${listId}-${rowIndex}`}
                            selected={activeIndex === rowIndex}
                            disabled={disabled}
                            query={normalized}
                            shortcut={
                              rowIndex < NODE_FLOW_MENTION_SHORTCUT_LIMIT ? rowIndex + 1 : null
                            }
                            onActive={() => setActive(rowIndex)}
                            onSelect={() => selectRow(row)}
                          />
                          {row.kind === "back" && <div className="nf-mention-divider" />}
                        </Fragment>
                      );
                    })}
                    {(group.id === "library" || group.id === "folder") && loading && (
                      <MentionLibrarySkeleton variant={inFolder ? "folder" : "single"} />
                    )}
                    {group.id === "folder" && !loading && !resultCount && <MentionLibraryStatus />}
                  </div>
                </Fragment>
              ))}
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
