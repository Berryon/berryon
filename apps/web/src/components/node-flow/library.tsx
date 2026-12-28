import {
  FolderSimpleIcon,
  FunnelSimpleIcon,
  ImagesIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  StarIcon,
  UploadSimpleIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { SubjectRef } from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AssetUploadInput, useAssetUpload } from "@/components/assets/asset-upload";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { OverlayLayer } from "@/components/ui/overlay-layer";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFlowHistoryInvalidation } from "@/hooks/use-flow-history";
import { quietApi, unwrap } from "@/lib/api";
import { type AssetFolderLike, assetFolderPath } from "@/lib/asset-folder-tree";
import { isComposingKey } from "@/lib/ime-keyboard";
import { createHistoryInsertMedia, planHistoryInsert } from "@/lib/node-flow-history-insert";
import { hasOpenRadixOverlay, isEditableKeyboardTarget } from "@/lib/overlay-keyboard";
import { useOptionalNodeFlowUI } from "./context";
import { NodeFlowHistoryPanel } from "./history-panel";
import { NodeFlowLibraryAssetActionDialogs } from "./library-asset-action-dialogs";
import { createLibraryUploadArchive } from "./library-assets-upload";
import { LibraryFolderActionDialogs, LibraryFolderRecovery } from "./library-folder-action-dialogs";
import { createLibraryFolderMove } from "./library-folder-move";
import { createLibraryFolderRename, isLibraryOwnerQuery } from "./library-folder-rename";
import { LibraryFolderTree } from "./library-folder-tree";
import { LibraryError, LibraryItems } from "./library-items";
import type { DropPoint } from "./library-media";
import type { InsertNodeFlowLibraryMedia, NodeFlowLibraryAsset } from "./library-types";
import { NodeFlowLibraryUploadFolderDialog } from "./library-upload-folder-dialog";
import { NodeFlowSubjectsDialog } from "./subjects";
import { NodeFlowTemplatesPanel, type NodeFlowTemplatesPanelProps } from "./templates";
import { type LibraryAssetActions, useLibraryAssetActions } from "./use-library-asset-actions";
import { useLibraryAssetFavorites, useLibraryFolders } from "./use-library-assets";
import { useLibraryFolderActions } from "./use-library-folder-actions";
import { useNodeFlowLibraryInsert } from "./use-library-insert";
import { nodeFlowWheelGuard } from "./wheel-guard";

interface LibraryProps {
  open: boolean;
  ownerId: string | null;
  projectId: string;
  disabled: boolean;
  onClose: () => void;
  onInsert: InsertNodeFlowLibraryMedia;
  editor?: NodeFlowTemplatesPanelProps["editor"];
  canvasRefs?: SubjectRef[];
  templateSeed?: NodeFlowTemplatesPanelProps["createIntent"];
  onOpenSubjects?: () => void;
}
type LibraryOperation =
  | "upload"
  | "insert"
  | "asset"
  | "folder-rename"
  | "folder-move"
  | "folder-action"
  | "create"
  | "archive";

/** Unmount each owner/project/opening so old UI and asynchronous work cannot be revived. */
export function NodeFlowLibrary(props: LibraryProps) {
  const ui = useOptionalNodeFlowUI();
  useFlowHistoryInvalidation(props.projectId, ui?.document.runs);
  if (!props.open || !props.ownerId) return null;
  return (
    <LibrarySession
      key={`${props.ownerId}:${props.projectId}`}
      {...props}
      ownerId={props.ownerId}
    />
  );
}

function LibrarySession({
  ownerId,
  projectId,
  disabled,
  onClose,
  onInsert,
  editor,
  canvasRefs = [],
  templateSeed,
}: LibraryProps & { ownerId: string }) {
  const { t } = useTranslation("nodeFlow");
  const client = useQueryClient();
  const [opening] = useState(() => crypto.randomUUID());
  const scopeKey = `${ownerId}:${projectId}:${opening}`;
  const [search, setSearch] = useState("");
  const ui = useOptionalNodeFlowUI();
  const [tab, setTab] = useState(templateSeed ? "templates" : "generated");
  const [dismissedSeed, setDismissedSeed] = useState<number>();
  const [foldersOpen, setFoldersOpen] = useState(false);
  const drawer = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = drawer.current;
    const root = el?.closest<HTMLElement>(".node-flow-canvas");
    const before = root?.style.getPropertyValue("--left-resource-inset");
    const publish = () => {
      if (el && root) root.style.setProperty("--left-resource-inset", `${el.offsetWidth}px`);
    };
    const resize = new ResizeObserver(publish);
    if (el) resize.observe(el);
    publish();
    const opener = document.activeElement;
    drawer.current
      ?.querySelector<HTMLElement>("[role=tab][aria-selected=true]")
      ?.focus({ preventScroll: true });
    return () => {
      resize.disconnect();
      if (before) root?.style.setProperty("--left-resource-inset", before);
      else root?.style.removeProperty("--left-resource-inset");
      if (opener instanceof HTMLElement && drawer.current?.contains(document.activeElement))
        opener.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (templateSeed) setTab("templates");
  }, [templateSeed]);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [creatingParentId, setCreatingParentId] = useState<string | null | undefined>();
  const [folderName, setFolderName] = useState("");
  const [creatingPending, setCreatingPending] = useState(false);
  const [createFailed, setCreateFailed] = useState(false);
  const [uploadFolderOpen, setUploadFolderOpen] = useState(false);
  const uploadDialogActive = useRef(false);
  const uploadFolder = useRef<string | null | undefined>(undefined);
  const [, refreshLibrary] = useReducer((value: number) => value + 1, 0);
  const operation = useRef<LibraryOperation | null>(null);
  const createLock = useRef(false);
  const createEpoch = useRef(0);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (
        e.key !== "Escape" ||
        e.repeat ||
        e.defaultPrevented ||
        isComposingKey(e) ||
        hasOpenRadixOverlay() ||
        isEditableKeyboardTarget(e.target)
      )
        return;
      if (e.target instanceof Element && drawer.current?.contains(e.target)) return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", close, true);
    return () => window.removeEventListener("keydown", close, true);
  }, [onClose]);
  const live = useRef({ mounted: true, disabled });
  if (disabled && !live.current.disabled) ++createEpoch.current;
  live.current.disabled = disabled;
  const claim = (name: LibraryOperation) => {
    if (!live.current.mounted || live.current.disabled || operation.current) return false;
    operation.current = name;
    refreshLibrary();
    return true;
  };
  const release = useCallback((name: LibraryOperation) => {
    if (operation.current !== name) return;
    operation.current = null;
    if (live.current.mounted) refreshLibrary();
  }, []);
  const blockedFor = (name: LibraryOperation) =>
    disabled || (operation.current !== null && operation.current !== name);
  const refreshOwner = () =>
    client.invalidateQueries({
      predicate: (query) => isLibraryOwnerQuery(query.queryKey, ownerId),
    });
  const folders = useLibraryFolders(ownerId, scopeKey);
  const favorites = useLibraryAssetFavorites({ ownerId, scopeKey });
  const insert: InsertNodeFlowLibraryMedia = (type, media, title, point) => {
    const accepted =
      point && editor
        ? !!editor.addNode(type, point, [], media, title, "output", "preserve")
        : onInsert(type, media, title);
    if (accepted && window.innerWidth < 640) onClose();
    return accepted;
  };
  const position = (p?: DropPoint) =>
    p && editor ? editor.graph.screenToFlowPosition(p) : undefined;
  const insertion = useNodeFlowLibraryInsert({
    open: true,
    ownerId,
    projectId,
    disabled: blockedFor("insert"),
    onInsert: insert,
  });
  const showFolder = (folderId: string | null) => {
    if (!live.current.mounted || live.current.disabled) return;
    setSearch("");
    const currentFolders = client.getQueryData<typeof folders.data>(folders.queryKey) ?? [];
    const path = folderId
      ? assetFolderPath(currentFolders, folderId).map((item) => item.id)
      : ["unfiled"];
    setExpanded((previous) => [...new Set([...previous, ...path])]);
    void refreshOwner();
  };
  const assetActions = useLibraryAssetActions({
    ownerId,
    scopeKey,
    disabled: blockedFor("asset"),
    onChanged: (change) => {
      if (!live.current.mounted || live.current.disabled) return;
      if (change && change.folderId !== undefined) {
        setFavoritesOpen(false);
        showFolder(change.folderId);
      } else void refreshOwner();
    },
  });
  const rowActions: LibraryAssetActions = {
    ...assetActions,
    begin: (action, asset) => {
      if (!claim("asset")) return false;
      const accepted = assetActions.begin(action, asset);
      if (!accepted) release("asset");
      return accepted;
    },
  };
  const folderActions = useLibraryFolderActions({
    ownerId,
    scopeKey,
    disabled: blockedFor("folder-action"),
    onCopied: (folderId, parentId) => {
      showFolder(parentId);
      setExpanded((previous) => [...new Set([...previous, folderId])]);
    },
  });
  const folderActionDialogs = {
    ...folderActions,
    cancel: () => {
      const cancelled = folderActions.cancel();
      if (cancelled) ++createEpoch.current;
      return cancelled;
    },
  };
  const [folderRename] = useState(() =>
    createLibraryFolderRename({
      rename: (folderId, name) =>
        unwrap(quietApi.api.assets.folders.update.$post({ json: { folderId, name } })),
      onRenamed: (folder) => {
        client.setQueryData<typeof folders.data>(folders.queryKey, (previous) =>
          previous?.map((item) => (item.id === folder.id ? { ...item, name: folder.name } : item)),
        );
        void refreshOwner();
      },
      notify: refreshLibrary,
    }),
  );
  folderRename.sync(!disabled);
  const renameState = folderRename.snapshot();
  const [folderMove] = useState(() =>
    createLibraryFolderMove({
      move: (folderId, parentId) =>
        unwrap(quietApi.api.assets.folders.update.$post({ json: { folderId, parentId } })),
      onMoved: (folder) => {
        client.setQueryData<typeof folders.data>(folders.queryKey, (previous) =>
          previous?.map((item) =>
            item.id === folder.id ? { ...item, parentId: folder.parentId ?? null } : item,
          ),
        );
        showFolder(folder.id);
      },
      onSettled: () => void refreshOwner(),
      notify: refreshLibrary,
    }),
  );
  folderMove.sync(!disabled);
  const moveState = folderMove.snapshot();
  const [archive] = useState(() =>
    createLibraryUploadArchive({
      update: (assetId, folderId) =>
        unwrap(quietApi.api.assets.update.$post({ json: { assetId, folderId } })),
      onArchived: showFolder,
      notify: refreshLibrary,
    }),
  );
  archive.sync(!disabled);
  useLayoutEffect(() => {
    live.current.mounted = true;
    archive.mount();
    folderRename.mount();
    folderMove.mount();
    return () => {
      live.current.mounted = false;
      ++createEpoch.current;
      archive.dispose();
      folderRename.dispose();
      folderMove.dispose();
      operation.current = null;
    };
  }, [archive, folderRename, folderMove]);
  useLayoutEffect(() => {
    if (!assetActions.busy && !createLock.current) release("asset");
    if (!renameState.folder && !renameState.pending) release("folder-rename");
    if (!moveState.folder && !moveState.pending && !createLock.current) release("folder-move");
    if (!folderActions.busy && !createLock.current) release("folder-action");
  });
  const upload = useAssetUpload({
    scopeKey: disabled ? null : scopeKey,
    fallbackErrorKey: "nodeFlow:library.uploadFailedRetry",
    onUploaded: async (asset, meta) => {
      if (!live.current.mounted || live.current.disabled) return;
      if (meta.deduplicated) {
        // A deduplicated upload reuses an existing asset; archiving would move it to the
        // selected folder, which the user did not ask for. Just refresh the current views.
        void client.invalidateQueries({
          queryKey: ["assets", "node-flow-library", ownerId, scopeKey],
        });
        return;
      }
      const target = uploadFolder.current;
      if (target === undefined) return;
      const archived = await archive.archive(asset.id, target, asset.title);
      if (
        !archived &&
        live.current.mounted &&
        !live.current.disabled &&
        archive.snapshot().some((item) => item.assetId === asset.id)
      )
        void client.invalidateQueries({
          queryKey: ["assets", "node-flow-library", ownerId, scopeKey],
        });
    },
  });
  useLayoutEffect(() => {
    const input = upload.inputRef.current;
    const cancel = () => release("upload");
    input?.addEventListener("cancel", cancel);
    return () => input?.removeEventListener("cancel", cancel);
  }, [upload.inputRef, release]);
  const cancelCreate = () => {
    ++createEpoch.current;
    setCreatingParentId(undefined);
    setFolderName("");
    setCreateFailed(false);
    if (!createLock.current) release("create");
  };
  useLayoutEffect(() => {
    if (!disabled) return;
    setCreatingParentId(undefined);
    setFolderName("");
    setCreateFailed(false);
    if (!createLock.current) release("create");
  }, [disabled, release]);
  const beginCreate = (parentId: string | null) => {
    if (!claim("create")) return;
    setFavoritesOpen(false);
    setSearch("");
    setCreatingParentId(parentId);
    setFolderName("");
    setCreateFailed(false);
    if (parentId) showFolder(parentId);
  };
  const createFolder = async (name: string, parentId?: string | null) => {
    if (createLock.current || disabled || !name.trim()) return null;
    const standalone = operation.current === null || operation.current === "create";
    if (operation.current === null && !claim("create")) return null;
    if (
      !standalone &&
      operation.current !== "upload" &&
      operation.current !== "asset" &&
      operation.current !== "folder-action" &&
      operation.current !== "folder-move"
    )
      return null;
    const epoch = ++createEpoch.current;
    createLock.current = true;
    setCreatingPending(true);
    setCreateFailed(false);
    try {
      const folder = await folders.createFolder(name, parentId);
      if (!live.current.mounted || live.current.disabled || epoch !== createEpoch.current)
        return null;
      client.setQueryData<typeof folders.data>(folders.queryKey, (previous) => [
        ...(previous ?? []).filter((item) => item.id !== folder.id),
        folder,
      ]);
      showFolder(folder.id);
      return folder;
    } catch {
      if (live.current.mounted && !live.current.disabled && epoch === createEpoch.current)
        setCreateFailed(true);
      return null;
    } finally {
      createLock.current = false;
      if (epoch !== createEpoch.current || !live.current.mounted || live.current.disabled)
        void refreshOwner();
      if (live.current.mounted) setCreatingPending(false);
      if (standalone && (epoch !== createEpoch.current || !live.current.mounted)) release("create");
      else if (operation.current === "upload" && !uploadDialogActive.current) release("upload");
    }
  };
  const create = async () => {
    if (!folderName.trim()) {
      cancelCreate();
      return;
    }
    const folder = await createFolder(folderName.trim(), creatingParentId);
    if (folder && live.current.mounted) {
      setCreatingParentId(undefined);
      setFolderName("");
      release("create");
    }
  };
  const query = search.trim();
  const blocked = disabled || operation.current !== null;
  const pathFor = (asset: NodeFlowLibraryAsset) => {
    const names =
      asset.folderId === null
        ? [t("library.unfiled")]
        : assetFolderPath(folders.data ?? [], asset.folderId ?? "").map((folder) => folder.name);
    return [t("library.personal"), ...names].join(" > ");
  };
  const listProps = {
    ownerId,
    scopeKey,
    disabled: blocked,
    pendingId: insertion.pendingId,
    favorites,
    onInsert: async (asset: NodeFlowLibraryAsset, point?: DropPoint) => {
      if (!claim("insert")) return;
      try {
        await insertion.insert(asset, position(point));
      } finally {
        release("insert");
      }
    },
    actions: rowActions,
  };
  const archiveFailures = archive.snapshot();
  const createInput = (
    <>
      <Input
        autoFocus
        className="h-8 text-xs"
        value={folderName}
        maxLength={100}
        disabled={creatingPending || disabled}
        aria-label={t("library.folderName")}
        placeholder={t("library.folderName")}
        onChange={(event) => setFolderName(event.target.value)}
        onKeyDown={(event) => {
          if (isComposingKey(event.nativeEvent)) return;
          if (event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            void create();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            cancelCreate();
          }
        }}
        onBlur={() => {
          if (!folderName.trim() && !creatingPending) cancelCreate();
        }}
      />
      {createFailed && (
        <p className="py-2 text-xs text-destructive" role="alert">
          {t("library.createFailed")}
        </p>
      )}
    </>
  );

  const folderView = (
    <>
      <Button
        type="button"
        variant="ghost"
        className="w-full justify-start text-xs"
        size="sm"
        disabled={blocked}
        onClick={() => beginCreate(null)}
      >
        <PlusIcon />
        {t("library.newFolder")}
      </Button>
      {creatingParentId === null && createInput}
      {folders.isLoading && (
        <p
          className="col-span-full flex flex-wrap items-center justify-center gap-2 px-2 py-5 text-center text-xs text-muted-foreground"
          role="status"
        >
          {t("library.loading")}
        </p>
      )}
      {folders.isError && <LibraryError onRetry={() => void folders.refetch()} />}
      <LibraryFolderTree
        folders={folders.data ?? []}
        expanded={expanded}
        setExpanded={setExpanded}
        blocked={blocked}
        disabled={disabled}
        creatingParentId={creatingParentId}
        createInput={createInput}
        rename={folderRename}
        mutationRecovery={folderActions.receipt !== null}
        onAction={(action, folder) => {
          if (!claim("folder-action")) return;
          if (!folderActions.begin(action, folder)) release("folder-action");
        }}
        onCreate={beginCreate}
        onRename={(folder) => {
          if (!claim("folder-rename")) return;
          if (!folderRename.begin(folder)) release("folder-rename");
        }}
        onMove={(folder: AssetFolderLike) => {
          if (!claim("folder-move")) return;
          if (!folderMove.begin(folder)) release("folder-move");
        }}
        renderItems={(folderId) => <LibraryItems {...listProps} folderId={folderId} />}
      />
    </>
  );
  const tabs = [
    ["generated", t("library.generated")],
    ["uploads", t("library.uploads")],
    ["templates", t("template.myTitle")],
    ["subjects", t("library.subjectTab")],
  ] as const;
  const filter = foldersOpen ? "folders" : favoritesOpen ? "favorites" : "all";
  const filterLabel = t("library.filter");
  const startUpload = () => {
    if (claim("upload")) {
      uploadDialogActive.current = true;
      setUploadFolderOpen(true);
    }
  };
  return (
    <OverlayLayer.Provider value={250}>
      <aside
        ref={(el) => {
          drawer.current = el;
          return nodeFlowWheelGuard(el);
        }}
        className="nodrag nopan nowheel pointer-events-auto absolute inset-y-0 left-[var(--agent-dock-inset,0px)] z-250 flex w-[min(360px,100%)] max-w-[calc(100%-var(--agent-dock-inset,0px)-var(--agent-right-dock-inset,0px))] flex-col border-r border-border bg-popover/95 text-foreground shadow-xl backdrop-blur-xl max-sm:w-full"
        data-canvas-shortcuts="off"
        data-left-panel="assets"
        aria-label={t("library.title")}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (
            e.key !== "Escape" ||
            e.defaultPrevented ||
            e.repeat ||
            isComposingKey(e.nativeEvent) ||
            hasOpenRadixOverlay() ||
            !(e.target instanceof Node && e.currentTarget.contains(e.target))
          )
            return;
          e.preventDefault();
          if (search) setSearch("");
          else onClose();
        }}
      >
        <Tabs
          value={tab}
          onValueChange={(value) => {
            if (tab === "templates" && value !== tab) setDismissedSeed(templateSeed?.nonce);
            setTab(value);
            setSearch("");
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <header className="flex h-12 shrink-0 items-center justify-between gap-1 border-b border-border/60 px-2">
            <TabsList
              aria-label={t("library.title")}
              className="flex min-w-0 flex-1 justify-evenly bg-transparent p-0"
            >
              {tabs.map(([value, label]) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  disabled={operation.current !== null && tab !== value}
                  className="h-8 rounded-full px-2 text-[12px] font-medium hover:bg-accent/60 data-[state=active]:bg-foreground/10 data-[state=active]:shadow-none max-[355px]:px-1 max-[355px]:text-[11px]"
                >
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 shrink-0"
              aria-label={t("close")}
              onClick={onClose}
            >
              <XIcon />
            </Button>
          </header>
          {tab !== "subjects" && (
            <div className="mx-3 mt-3 flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <MagnifyingGlassIcon
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  className="h-9 rounded-xl bg-muted/40 pl-8 text-[13px] md:text-[13px]"
                  value={search}
                  disabled={operation.current !== null}
                  maxLength={255}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t(
                    tab === "generated" ? "library.searchGenerated" : "library.search",
                  )}
                  aria-label={t("library.search")}
                />
              </div>
              {tab === "uploads" && (
                <>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant={filter === "all" ? "ghost" : "secondary"}
                        size="icon"
                        className="size-8 shrink-0"
                        disabled={blocked}
                        aria-label={filterLabel}
                        title={filterLabel}
                      >
                        {foldersOpen ? (
                          <FolderSimpleIcon />
                        ) : favoritesOpen ? (
                          <StarIcon weight="fill" />
                        ) : (
                          <FunnelSimpleIcon />
                        )}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuRadioGroup
                        value={filter}
                        onValueChange={(value) => {
                          setFoldersOpen(value === "folders");
                          setFavoritesOpen(value === "favorites");
                          if (value === "folders") setSearch("");
                        }}
                      >
                        <DropdownMenuRadioItem className="gap-2 text-[13px]" value="all">
                          <ImagesIcon className="size-4" />
                          {t("library.all")}
                        </DropdownMenuRadioItem>
                        <DropdownMenuRadioItem className="gap-2 text-[13px]" value="folders">
                          <FolderSimpleIcon className="size-4" />
                          {t("library.folders")}
                        </DropdownMenuRadioItem>
                        <DropdownMenuRadioItem className="gap-2 text-[13px]" value="favorites">
                          <StarIcon className="size-4" />
                          {t("library.favorites")}
                        </DropdownMenuRadioItem>
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    className="size-8 shrink-0"
                    aria-label={t("library.upload")}
                    title={t("library.upload")}
                    disabled={blocked}
                    onClick={startUpload}
                  >
                    <UploadSimpleIcon />
                  </Button>
                </>
              )}
            </div>
          )}
          <TabsContent
            value="generated"
            className="min-h-0 flex-1 p-3 pt-1 data-[state=active]:flex data-[state=active]:flex-col"
          >
            <NodeFlowHistoryPanel
              open={tab === "generated"}
              projectId={projectId}
              disabled={blocked}
              onClose={onClose}
              search={query}
              onInsert={(task, result, point) => {
                const plan = planHistoryInsert({
                  task,
                  result,
                  disabled: blocked,
                  untitledTitle: t("history.untitled"),
                });
                if (plan.kind !== "insert") return plan.kind;
                return insert(plan.input.type, plan.input.media, plan.input.title, position(point))
                  ? "inserted"
                  : "failed";
              }}
              onInsertLocal={(result, title, point) => {
                const media = createHistoryInsertMedia(result);
                if (!media || (result.mediaType !== "image" && result.mediaType !== "video"))
                  return "invalid";
                return insert(result.mediaType, media, title, position(point))
                  ? "inserted"
                  : "failed";
              }}
            />
          </TabsContent>
          <TabsContent
            value="uploads"
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3"
          >
            {foldersOpen && !query ? (
              folderView
            ) : (
              <LibraryItems
                {...listProps}
                favoriteOnly={favoritesOpen}
                folderId={undefined}
                search={query}
                pathFor={pathFor}
              />
            )}
          </TabsContent>
          <TabsContent
            value="templates"
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pt-1"
          >
            {editor && ui ? (
              <NodeFlowTemplatesPanel
                open={tab === "templates"}
                editor={editor}
                document={ui.document}
                search={query}
                disabled={blocked}
                createIntent={dismissedSeed === templateSeed?.nonce ? null : templateSeed}
                onOpenChange={(next) => {
                  if (!next) onClose();
                }}
              />
            ) : (
              <p className="py-8 text-center text-xs text-muted-foreground">
                {t("template.emptyHint")}
              </p>
            )}
          </TabsContent>
          <TabsContent
            value="subjects"
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pt-1 data-[state=active]:flex data-[state=active]:flex-col"
          >
            <NodeFlowSubjectsDialog
              embedded
              open={tab === "subjects"}
              canvasRefs={canvasRefs}
              onOpenChange={(next) => {
                if (!next) onClose();
              }}
            />
          </TabsContent>
        </Tabs>
        {favorites.failed && (
          <div
            className="col-span-full flex flex-wrap items-center justify-center gap-2 px-2 py-5 text-center text-xs text-muted-foreground"
            role="alert"
          >
            <span>{t("library.favoriteFailed")}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={blocked}
              onClick={() => void favorites.retry()}
            >
              {t("library.retry")}
            </Button>
          </div>
        )}
        <LibraryFolderRecovery
          actions={folderActions}
          disabled={blocked}
          onResume={() => {
            if (!claim("folder-action")) return;
            if (!folderActions.resume()) release("folder-action");
          }}
        />
        {insertion.message && (
          <p
            className="col-span-full flex flex-wrap items-center justify-center gap-2 px-2 py-5 text-center text-xs text-muted-foreground"
            role="status"
          >
            {insertion.message}
          </p>
        )}
        {upload.uploadProgress && (
          <p
            className="col-span-full flex flex-wrap items-center justify-center gap-2 px-2 py-5 text-center text-xs text-muted-foreground"
            role="status"
          >
            {t("library.uploadProgress", upload.uploadProgress)}
          </p>
        )}
        {upload.failedFiles.length > 0 && (
          <div className="col-span-full flex flex-wrap items-center justify-center gap-2 px-2 py-5 text-center text-xs text-muted-foreground gap-1">
            <span role="alert">
              {t("library.uploadFailedCount", { count: upload.failedFiles.length })}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={upload.isUploading}
              onClick={() => upload.retryFailed()}
            >
              {t("library.retryUpload")}
            </Button>
          </div>
        )}
        {archiveFailures.length > 0 && (
          <div className="max-h-36 overflow-y-auto">
            {archiveFailures.map((item) => (
              <div
                key={item.assetId}
                className="col-span-full flex flex-wrap items-center justify-center gap-2 px-2 py-5 text-center text-xs text-muted-foreground gap-1"
              >
                <strong>{item.title}</strong>
                <span role="alert">{t("library.archiveFailed")}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={blocked || item.pending}
                  onClick={async () => {
                    if (!claim("archive")) return;
                    try {
                      await archive.retry(item.assetId);
                    } finally {
                      release("archive");
                    }
                  }}
                >
                  {t("library.retryArchive")}
                </Button>
              </div>
            ))}
          </div>
        )}
        <AssetUploadInput
          inputRef={upload.inputRef}
          handleFiles={async (files) => {
            if (operation.current !== "upload") return;
            try {
              await upload.handleFiles(files);
            } finally {
              release("upload");
            }
          }}
        />
        {uploadFolderOpen && (
          <NodeFlowLibraryUploadFolderDialog
            folders={folders.data ?? []}
            disabled={blockedFor("upload") || upload.isUploading || creatingPending}
            loading={folders.isLoading}
            failed={folders.isError}
            onRetry={() => void folders.refetch()}
            onCancel={() => {
              ++createEpoch.current;
              uploadDialogActive.current = false;
              setUploadFolderOpen(false);
              if (!createLock.current) release("upload");
            }}
            onCreateFolder={createFolder}
            onConfirm={(folderId) => {
              if (blockedFor("upload") || upload.isUploading) return;
              uploadFolder.current = folderId;
              uploadDialogActive.current = false;
              setUploadFolderOpen(false);
              upload.openFilePicker();
            }}
          />
        )}
        {moveState.folder && (
          <NodeFlowLibraryUploadFolderDialog
            key={moveState.folder.id}
            purpose="folder-move"
            movingFolderId={moveState.folder.id}
            message={moveState.failed ? t("library.folderMoveFailed") : null}
            folders={folders.data ?? []}
            disabled={blockedFor("folder-move") || moveState.pending || creatingPending}
            loading={folders.isLoading}
            failed={folders.isError}
            onRetry={() => void folders.refetch()}
            onCancel={() => {
              ++createEpoch.current;
              folderMove.cancel();
            }}
            onCreateFolder={createFolder}
            onConfirm={(folderId) => {
              if (folderId !== null && !blockedFor("folder-move"))
                void folderMove.submit(folderId, folders.data ?? []);
            }}
          />
        )}
        <NodeFlowLibraryAssetActionDialogs
          actions={rowActions}
          folders={folders.data ?? []}
          foldersLoading={folders.isLoading}
          foldersFailed={folders.isError}
          onRetryFolders={() => void folders.refetch()}
          onCreateFolder={createFolder}
        />
        <LibraryFolderActionDialogs
          actions={folderActionDialogs}
          folders={folders.data ?? []}
          loading={folders.isLoading}
          failed={folders.isError}
          disabled={blockedFor("folder-action") || creatingPending}
          onRetryFolders={() => void folders.refetch()}
          onCreateFolder={createFolder}
        />
      </aside>
    </OverlayLayer.Provider>
  );
}
