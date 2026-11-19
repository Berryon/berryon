import {
  ArrowLeftIcon,
  FolderSimpleIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  StarIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AssetUploadInput, useAssetUpload } from "@/components/assets/asset-upload";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { quietApi, unwrap } from "@/lib/api";
import { type AssetFolderLike, assetFolderPath } from "@/lib/asset-folder-tree";
import { isComposingKey } from "@/lib/ime-keyboard";
import { NodeFlowLibraryAssetActionDialogs } from "./library-asset-action-dialogs";
import { createLibraryUploadArchive } from "./library-assets-upload";
import { LibraryFolderActionDialogs, LibraryFolderRecovery } from "./library-folder-action-dialogs";
import { createLibraryFolderMove } from "./library-folder-move";
import { createLibraryFolderRename, isLibraryOwnerQuery } from "./library-folder-rename";
import { LibraryFolderTree } from "./library-folder-tree";
import { LibraryError, LibraryItems } from "./library-items";
import { NodeFlowLibraryTeam } from "./library-team";
import type { InsertNodeFlowLibraryMedia, NodeFlowLibraryAsset } from "./library-types";
import { NodeFlowLibraryUploadFolderDialog } from "./library-upload-folder-dialog";
import { type LibraryAssetActions, useLibraryAssetActions } from "./use-library-asset-actions";
import { useLibraryAssetFavorites, useLibraryFolders } from "./use-library-assets";
import { useLibraryFolderActions } from "./use-library-folder-actions";
import { useNodeFlowLibraryInsert } from "./use-library-insert";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./library.css";

interface LibraryProps {
  open: boolean;
  ownerId: string | null;
  projectId: string;
  disabled: boolean;
  onClose: () => void;
  onInsert: InsertNodeFlowLibraryMedia;
  /** Opens the subject library dialog; the entry stays disabled when omitted. */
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
  onOpenSubjects,
}: LibraryProps & { ownerId: string }) {
  const { t } = useTranslation("nodeFlow");
  const client = useQueryClient();
  const [opening] = useState(() => crypto.randomUUID());
  const scopeKey = `${ownerId}:${projectId}:${opening}`;
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"personal" | "team">("personal");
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
  // Escape closes the panel as an a11y alternative to the back button. Inner dialogs, menus and
  // text inputs keep their own Escape handling; this only fires for the panel itself.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || isComposingKey(event)) return;
      if (
        event.target instanceof Element &&
        event.target.closest(
          "[role='dialog'], [role='menu'], input, textarea, [contenteditable='true']",
        )
      )
        return;
      if (
        document.querySelector(
          "[role='dialog'][data-state='open'], [role='menu'][data-state='open']",
        )
      )
        return;
      onClose();
    };
    // Capture phase: the panel root stops React synthetic keydown propagation, so a bubble-phase
    // window listener would never see Escape while focus is inside the panel.
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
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
  const insertion = useNodeFlowLibraryInsert({
    open: true,
    ownerId,
    projectId,
    disabled: blockedFor("insert"),
    onInsert,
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
    onInsert: async (asset: NodeFlowLibraryAsset) => {
      if (!claim("insert")) return;
      try {
        await insertion.insert(asset);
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
        className="nf-library-folder-input"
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
        <p className="nf-library-error" role="alert">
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
        className="nf-library-unavailable"
        disabled={blocked}
        onClick={() => {
          if (!live.current.mounted || live.current.disabled) return;
          setSearch("");
          setFavoritesOpen(true);
        }}
      >
        <StarIcon />
        {t("library.favorites")}
      </Button>
      <Button
        type="button"
        variant="ghost"
        className="nf-library-unavailable"
        disabled={!onOpenSubjects}
        onClick={() => {
          if (!live.current.mounted || !onOpenSubjects) return;
          onOpenSubjects();
        }}
      >
        <FolderSimpleIcon />
        {t("library.subjects")}
        {!onOpenSubjects && ` · ${t("library.unavailable")}`}
      </Button>
      <p className="nf-library-section">{t("library.folders")}</p>
      {creatingParentId === null && createInput}
      {folders.isLoading && (
        <p className="nf-library-status" role="status">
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
  const favoritesView = (
    <>
      <div className="nf-library-favorites-header">
        <p className="nf-library-section">{t("library.favorites")}</p>
        <Button type="button" variant="ghost" size="sm" onClick={() => setFavoritesOpen(false)}>
          <ArrowLeftIcon />
          {t("library.folders")}
        </Button>
      </div>
      <LibraryItems {...listProps} folderId={undefined} favoriteOnly pathFor={pathFor} />
    </>
  );
  const searchView = (
    <LibraryItems
      key={query}
      {...listProps}
      folderId={undefined}
      search={query}
      pathFor={pathFor}
    />
  );
  let libraryContent = folderView;
  if (query) libraryContent = searchView;
  else if (favoritesOpen) libraryContent = favoritesView;

  return (
    <aside
      ref={nodeFlowWheelGuard}
      className="nf-library nodrag nopan nowheel"
      aria-label={t("library.title")}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <header className="nf-library-header">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("library.back")}
          onClick={onClose}
        >
          <ArrowLeftIcon />
        </Button>
        <strong>{t("library.title")}</strong>
        <Button type="button" variant="ghost" size="sm" disabled title={t("library.unavailable")}>
          {t("library.aiCharacters")}
        </Button>
        {tab === "personal" && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={blocked}
                aria-label={t("library.add")}
              >
                <PlusIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="bottom"
              align="end"
              onCloseAutoFocus={(event) => {
                if (operation.current === "create") event.preventDefault();
              }}
            >
              <DropdownMenuItem
                onSelect={() => {
                  if (claim("upload")) {
                    uploadDialogActive.current = true;
                    setUploadFolderOpen(true);
                  }
                }}
              >
                <UploadSimpleIcon />
                {t("library.upload")}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  beginCreate(null);
                }}
              >
                <FolderSimpleIcon />
                {t("library.newFolder")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>
      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value === "team" ? "team" : "personal")}
        className="nf-library-tabs"
      >
        <TabsList aria-label={t("library.title")}>
          <TabsTrigger value="personal">{t("library.personal")}</TabsTrigger>
          <TabsTrigger value="team">{t("library.team")}</TabsTrigger>
        </TabsList>
        <TabsContent value="personal" className="nf-library-content">
          <div className="nf-library-search">
            <MagnifyingGlassIcon aria-hidden />
            <Input
              value={search}
              disabled={operation.current === "create" || operation.current === "folder-rename"}
              maxLength={255}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Escape" || isComposingKey(event.nativeEvent)) return;
                event.preventDefault();
                event.stopPropagation();
                // First Escape clears an active search; an empty search closes the panel.
                if (search) setSearch("");
                else onClose();
              }}
              placeholder={t("library.search")}
              aria-label={t("library.search")}
            />
          </div>
          <div className="nf-library-scroll">{libraryContent}</div>
        </TabsContent>
        <TabsContent value="team" className="nf-library-content">
          <NodeFlowLibraryTeam
            ownerId={ownerId}
            projectId={projectId}
            disabled={disabled}
            onInsert={onInsert}
          />
        </TabsContent>
      </Tabs>
      {favorites.failed && (
        <div className="nf-library-status" role="alert">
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
        <p className="nf-library-status" role="status">
          {insertion.message}
        </p>
      )}
      {upload.uploadProgress && (
        <p className="nf-library-status" role="status">
          {t("library.uploadProgress", upload.uploadProgress)}
        </p>
      )}
      {upload.failedFiles.length > 0 && (
        <div className="nf-library-status nf-library-archive">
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
        <div className="nf-library-archive-queue">
          {archiveFailures.map((item) => (
            <div key={item.assetId} className="nf-library-status nf-library-archive">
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
  );
}
