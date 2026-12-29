import {
  type Editor,
  getSnapshot,
  loadSnapshot,
  type TLAssetId,
  type TLRecord,
  type TLUiComponents,
  Tldraw,
} from "tldraw";
import { LoadingScreen } from "@/components/loading-screen";
import { canvasLayerOverrides } from "./canvas-layer-overrides";
import "tldraw/tldraw.css";
import type { BrandBrief, BrandContext, CanvasDelta } from "@repo/shared";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useBlocker } from "react-router";
import { toast } from "sonner";
import { env } from "@/env";
import { usePreventBrowserZoom } from "@/hooks/use-prevent-browser-zoom";
import type { BrandBindingStatus } from "@/lib/brand-brief";
import { notifyCanvasSaved, notifyCanvasSaveError, onCanvasSaveRequest } from "@/lib/canvas-events";
import { registerGroupDeleteProtection } from "@/lib/canvas-layer-actions";
import { migrateVideoShapes } from "@/lib/canvas-migration";
import { createCanvasSaveQueue, saveBeforeCanvasDeparture } from "@/lib/canvas-save-queue";
import { removeTypographyShapesFromSnapshot } from "@/lib/canvas-snapshot-migration";
import { handleExternalFiles } from "@/lib/canvas-upload-handler";
import { generateNameFromFileName } from "@/lib/card-name-utils";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { DEFAULT_MAX_IMAGE_SIZE, type ImageMeta } from "@/lib/image-assets";
import { hasPendingGenerationDraft } from "@/lib/pending-generation-draft-storage";
import { DEFAULT_VIDEO_PLACEHOLDER_BASE_SIZE } from "@/lib/placeholder-layout";
import { StickyNoteTool } from "@/lib/shapes/sticky-note/sticky-note-tool";
import { useTheme } from "@/providers/theme-provider";
import { AGENT_PANEL_MAXIMIZED_MAX_WIDTH, useAgentStore } from "@/stores/use-agent-store";
import { selectUploadingCount, useAIStore } from "@/stores/use-ai-store";
import {
  LEFT_RESOURCE_DRAWER_WIDTH,
  RIGHT_DRAWER_WIDTH,
  useCanvasRailStore,
} from "@/stores/use-canvas-rail-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { AgentQuestionCanvasPicker } from "./agent-question-canvas-picker";
import { BrandKitChip } from "./brand-kit-pill";
import { CanvasAssetDialog } from "./canvas-asset-dialog";
import { useCanvasBackgroundTheme } from "./canvas-background-themes";
import { CanvasContextMenu } from "./canvas-context-menu";
import { CanvasEmptyState } from "./canvas-empty-state";
import {
  CanvasImportMediaSeeder,
  type InitialCanvasImportMedia,
} from "./canvas-import-media-seeder";
import { CanvasInner, isValidSnapshot } from "./canvas-inner";
import { CanvasMediaProvider } from "./canvas-media-preview";
import { CanvasMediaPreviewHost } from "./canvas-media-preview-host";
import { CanvasNavigationPanel } from "./canvas-navigation-panel";
import { CanvasProjectMenu } from "./canvas-project-menu";
import { CanvasRailToolbar } from "./canvas-rail-toolbar";
import { CanvasResourceDrawer } from "./canvas-resource-drawer";
import { CanvasRightDrawer } from "./canvas-right-drawer";
import { CanvasShortcutsModal } from "./canvas-shortcuts-modal";
import { CanvasStarterCaseSeeder } from "./canvas-starter-case-seeder";
import { CanvasTopBar } from "./canvas-top-bar";
import { getDefaultCanvasUserPreferences } from "./canvas-user-preferences";
import { ChatPanel } from "./chat-panel";
import { CropAwareCanvasTools } from "./crop-aware-canvas-tools";
import { CanvasDeliveries } from "./deliverable/canvas-deliveries";
import { GeneratingOverlay } from "./generating-overlay";
import { GenerationTaskSync } from "./generation-task-sync";
import { ImagePinCanvasLayer } from "./image-pin-canvas-layer";
import { InpaintingOverlay } from "./inpainting-overlay";
import { MockupDragDropBridge } from "./mockup/mockup-drag-drop-bridge";
import { MockupToolbar } from "./mockup/mockup-toolbar";
import { PickRefImageOverlay } from "./pick-ref-image-overlay";
import { ScriptToolbar } from "./script-toolbar";
import { ShapeStyleToolbar } from "./shape-style-toolbar";
import { StickyNoteToolbar } from "./sticky-note/sticky-note-toolbar";
import { StoryboardTableFloatingBar } from "./storyboard-table-floating-bar";
import { SvgToolbar } from "./svg-toolbar";
import { TextSelectionToolbar } from "./text-selection-toolbar";
import { canvasAssetUrls, canvasShapeUtils } from "./tldraw-config";
import { tldrawErrorComponents } from "./tldraw-error-fallbacks";
import { UploadingOverlay } from "./uploading-overlay";

const AUTO_SAVE_DELAY = 2000;
const MAX_DELTA_RECORDS = 250;
const CONFLICT_TOAST_ID = "canvas-save-conflict";

export interface CanvasSavePayload {
  document: unknown;
  session: unknown;
  delta?: CanvasDelta;
  baseRevision?: number;
  forceOverwrite?: boolean;
}

export interface LatestCanvasProject {
  canvasData: unknown;
  canvasRevision?: number;
}

interface PendingCanvasDelta {
  added: Map<string, unknown>;
  updated: Map<string, unknown>;
  removed: Set<string>;
  overflowed: boolean;
}

function createEmptyPendingDelta(): PendingCanvasDelta {
  return {
    added: new Map(),
    updated: new Map(),
    removed: new Set(),
    overflowed: false,
  };
}

function isCanvasRevisionConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  return code === "CANVAS_DELTA_REVISION_MISMATCH" || code === "CANVAS_REVISION_CONFLICT";
}

function mergePendingDeltas(
  base: PendingCanvasDelta,
  newer: PendingCanvasDelta,
): PendingCanvasDelta {
  const merged: PendingCanvasDelta = {
    added: new Map(base.added),
    updated: new Map(base.updated),
    removed: new Set(base.removed),
    overflowed: base.overflowed || newer.overflowed,
  };
  if (merged.overflowed) return merged;

  for (const [id, record] of newer.added) {
    merged.removed.delete(id);
    merged.added.set(id, record);
  }
  for (const [id, record] of newer.updated) {
    merged.removed.delete(id);
    if (merged.added.has(id)) {
      merged.added.set(id, record);
    } else {
      merged.updated.set(id, record);
    }
  }
  for (const id of newer.removed) {
    if (merged.added.has(id)) {
      merged.added.delete(id);
    } else {
      merged.updated.delete(id);
      merged.removed.add(id);
    }
  }
  if (merged.added.size + merged.updated.size + merged.removed.size > MAX_DELTA_RECORDS) {
    merged.overflowed = true;
  }
  return merged;
}

function getSnapshotSchema(snapshot: unknown): unknown {
  if (!snapshot || typeof snapshot !== "object" || !("document" in snapshot)) return null;
  const doc = (snapshot as { document?: unknown }).document;
  if (!doc || typeof doc !== "object" || !("schema" in doc)) return null;
  return (doc as { schema?: unknown }).schema ?? null;
}

function runStoreAsRemote(editor: Editor, fn: () => void): void {
  if (typeof editor.store.mergeRemoteChanges === "function") {
    editor.store.mergeRemoteChanges(fn);
  } else {
    fn();
  }
}

function applyRemoteSnapshot(
  editor: Editor,
  rawSnapshot: unknown,
  preserveSession?: unknown,
): boolean {
  const { snapshot, removedCount } = removeTypographyShapesFromSnapshot(rawSnapshot);
  const target =
    preserveSession !== undefined && snapshot && typeof snapshot === "object"
      ? { ...(snapshot as Record<string, unknown>), session: preserveSession }
      : snapshot;
  runStoreAsRemote(editor, () => {
    loadSnapshot(editor.store, target as Parameters<typeof loadSnapshot>[1]);
    migrateVideoShapes(editor);
  });
  return removedCount > 0;
}

function tryRebaseDeltaOntoServer(
  editor: Editor,
  latestCanvasData: unknown,
  localSnapshot: { document: unknown; session: unknown },
  delta: PendingCanvasDelta,
): boolean {
  if (!isValidSnapshot(latestCanvasData)) return false;
  if (
    JSON.stringify(getSnapshotSchema(latestCanvasData)) !==
    JSON.stringify(getSnapshotSchema(localSnapshot))
  ) {
    return false;
  }

  try {
    const { snapshot } = removeTypographyShapesFromSnapshot(latestCanvasData);
    const target =
      snapshot && typeof snapshot === "object"
        ? { ...(snapshot as Record<string, unknown>), session: localSnapshot.session }
        : snapshot;

    runStoreAsRemote(editor, () => {
      loadSnapshot(editor.store, target as Parameters<typeof loadSnapshot>[1]);
      migrateVideoShapes(editor);

      if (delta.removed.size > 0) {
        const idsToRemove: Array<TLRecord["id"]> = [];
        for (const id of delta.removed) {
          const recordId = id as TLRecord["id"];
          if (typeof editor.store.has !== "function" || editor.store.has(recordId)) {
            idsToRemove.push(recordId);
          }
        }
        if (idsToRemove.length > 0) {
          editor.store.remove(idsToRemove);
        }
      }

      const recordsToPut = [...delta.added.values(), ...delta.updated.values()] as TLRecord[];
      if (recordsToPut.length > 0) {
        editor.store.put(recordsToPut);
      }
    });
    return true;
  } catch {
    // Restore local snapshot verbatim so a failed merge never discards user edits.
    try {
      runStoreAsRemote(editor, () => {
        loadSnapshot(editor.store, localSnapshot as Parameters<typeof loadSnapshot>[1]);
      });
    } catch {
      // Ignore rollback failure.
    }
    return false;
  }
}

interface TldrawCanvasProps {
  deliverablesEnabled?: boolean;
  projectId: string;
  projectName: string;
  canvasData?: unknown;
  canvasRevision?: number;
  isRevalidatingCache?: boolean;
  supportsCanvasDelta?: boolean;
  onSave: (
    data: CanvasSavePayload,
  ) => Promise<{ canvasRevision?: number; reviewRevision?: number } | undefined>;
  onFetchLatestProject?: () => Promise<LatestCanvasProject | null>;
  onRename?: (newName: string) => void;
  isSaving: boolean;
  starterCaseId?: string | null;
  onStarterCaseSeeded?: () => void;
  initialImportMedia?: InitialCanvasImportMedia | null;
  initialImportPending?: boolean;
  onInitialImportMediaHandled?: () => void;
  brandBrief?: (BrandBrief & { status: "ready" }) | null;
  brandContext?: BrandContext | null;
  brandBindingStatus?: BrandBindingStatus;
}

type SaveStatus = "idle" | "saving" | "saved" | "error";

let canvasPropsStore: {
  projectId: string;
  projectName: string;
  onSave: () => void;
  onRename?: (newName: string) => void;
  isSaving: boolean;
  saveStatus: SaveStatus;
  emptyStateHydrated: boolean;
  emptyStateSuppressed: boolean;
  starterCaseId: string | null;
  canSeedStarterCase: boolean;
  onStarterCaseSeeded: () => void;
  initialImportMedia: InitialCanvasImportMedia | null;
  onInitialImportMediaHandled: () => void;
  brandBrief: (BrandBrief & { status: "ready" }) | null;
  brandContext: BrandContext | null;
  brandBindingStatus: BrandBindingStatus;
} | null = null;

function InFrontOfTheCanvas() {
  const props = canvasPropsStore;

  return (
    <>
      <CanvasStarterCaseSeeder
        starterCaseId={props?.starterCaseId}
        canSeed={props?.canSeedStarterCase}
        onSeeded={props?.onStarterCaseSeeded}
      />
      <CanvasImportMediaSeeder
        ready={props?.emptyStateHydrated ?? false}
        media={props?.initialImportMedia ?? null}
        onSettled={props?.onInitialImportMediaHandled ?? (() => undefined)}
      />
      <CanvasRailToolbar />
      <ShapeStyleToolbar />
      <TextSelectionToolbar />
      <SvgToolbar />
      <CropAwareCanvasTools projectId={props?.projectId} />
      <MockupDragDropBridge />
      <MockupToolbar projectId={props?.projectId} />
      <ScriptToolbar />
      <StickyNoteToolbar />
      <StoryboardTableFloatingBar />
      <GeneratingOverlay />
      <InpaintingOverlay />
      <PickRefImageOverlay />
      <AgentQuestionCanvasPicker />
      <UploadingOverlay />
      <CanvasAssetDialog />
      <CanvasResourceDrawer
        projectId={props?.projectId ?? ""}
        brandBrief={props?.brandBrief ?? null}
      />
      <CanvasRightDrawer projectId={props?.projectId ?? ""} />
      <CanvasShortcutsModal />
      <CanvasTopBar
        projectId={props?.projectId ?? ""}
        projectName={props?.projectName ?? ""}
        onRename={props?.onRename}
        onSave={props?.onSave}
        isSaving={props?.isSaving ?? false}
        saveStatus={props?.saveStatus ?? "idle"}
      />
      <CanvasEmptyState
        key={props?.projectId}
        projectId={props?.projectId ?? ""}
        hydrated={props?.emptyStateHydrated ?? false}
        suppressed={props?.emptyStateSuppressed ?? true}
      />
    </>
  );
}

// biome-ignore format: compact null panel config
const hiddenPanels = { StylePanel: null, MainMenu: null, PageMenu: null, ActionsMenu: null, HelpMenu: null, QuickActions: null, HelperButtons: null, DebugMenu: null, DebugPanel: null, MenuPanel: null, TopPanel: null, SharePanel: null, ImageToolbar: null, VideoToolbar: null, Toolbar: null } satisfies Partial<TLUiComponents>;
const uiComponents: Partial<TLUiComponents> = {
  ...hiddenPanels,
  ContextMenu: CanvasContextMenu,
  NavigationPanel: CanvasNavigationPanel,
};

const customTools = [StickyNoteTool];
const TLDRAW_OPTIONS = { createTextOnCanvasDoubleClick: false } as const;
const TLDRAW_COMPONENTS = {
  InFrontOfTheCanvas,
  OnTheCanvas: ImagePinCanvasLayer,
  LoadingScreen,
  ...tldrawErrorComponents,
  ...uiComponents,
};

export function TldrawCanvas({
  deliverablesEnabled = false,
  projectId,
  projectName,
  canvasData,
  canvasRevision,
  isRevalidatingCache = false,
  supportsCanvasDelta = false,
  onSave,
  onFetchLatestProject,
  onRename,
  isSaving,
  starterCaseId = null,
  onStarterCaseSeeded,
  initialImportMedia = null,
  initialImportPending = false,
  onInitialImportMediaHandled,
  brandBrief = null,
  brandContext = null,
  brandBindingStatus = "checking",
}: TldrawCanvasProps) {
  const setProjectId = useAIStore((state) => state.setProjectId);
  const setGenerationTaskProjectId = useGenerationTaskStore((state) => state.setProjectId);
  const { resolvedTheme } = useTheme();
  // Descendant namespace loading must suspend before tldraw mounts. Suspending its
  // effect-created editor during initialization can repeatedly recreate the store.
  const { t } = useTranslation([
    "canvas",
    "projects",
    "starterCases",
    "assets",
    "brandKits",
    "review",
    "sharing",
  ]);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [starterSeedReadyKey, setStarterSeedReadyKey] = useState<string | null>(null);
  const starterSeedKey = projectId;

  const editorRef = useRef<Editor | null>(null);
  const hasInitialPendingGenerationDraftRef = useRef(hasPendingGenerationDraft(projectId));
  const [hasInitialPendingGenerationDraft, setHasInitialPendingGenerationDraft] = useState(
    hasInitialPendingGenerationDraftRef.current,
  );
  const saveQueueRef = useRef(createCanvasSaveQueue());
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDeltaRef = useRef<PendingCanvasDelta>(createEmptyPendingDelta());
  const isHydratedRef = useRef(false);
  // Single source of truth for the revision currently applied in the live editor
  // (updated only on snapshot load or our own successful save — never blindly from props).
  const appliedRevisionRef = useRef<number | null>(null);

  const supportsCanvasDeltaRef = useRef(supportsCanvasDelta);
  supportsCanvasDeltaRef.current = supportsCanvasDelta;

  const isRevalidatingCacheRef = useRef(isRevalidatingCache);
  isRevalidatingCacheRef.current = isRevalidatingCache;

  const canApplyRemoteRevision = useCallback(() => !saveQueueRef.current.isDirty(), []);

  const handleSnapshotApplied = useCallback((revision: number | null, forceFullSave = false) => {
    appliedRevisionRef.current = revision;
    isHydratedRef.current = true;
    pendingDeltaRef.current = createEmptyPendingDelta();
    if (forceFullSave) {
      pendingDeltaRef.current.overflowed = true;
    }
  }, []);

  const showInitialPanel = useEffectEvent(() => {
    const panel = useAgentStore.getState();
    if (
      env.VITE_SELF_HOST_MODE &&
      window.innerWidth < 768 &&
      isValidSnapshot(canvasData) &&
      !hasInitialPendingGenerationDraftRef.current
    ) {
      panel.closePanel();
    } else {
      panel.openPanel();
    }
  });

  useLayoutEffect(() => {
    setGenerationTaskProjectId(projectId);
    setProjectId(projectId);
    showInitialPanel();
  }, [projectId, setGenerationTaskProjectId, setProjectId]);

  const handleInitialPendingDraftHandled = useCallback(() => {
    setHasInitialPendingGenerationDraft(false);
  }, []);

  const performSaveRef = useRef<
    | ((
        showToast: boolean,
        requestId?: string,
        dirtyOnly?: boolean,
        forceOverwrite?: boolean,
      ) => Promise<boolean>)
    | null
  >(null);

  const reloadLatestFromServer = useCallback(async () => {
    if (!onFetchLatestProject || !editorRef.current) return;
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    try {
      const latest = await onFetchLatestProject();
      if (!latest || !editorRef.current || !isValidSnapshot(latest.canvasData)) {
        toast.error(t("page.loadProjectFailed"));
        return;
      }
      const hadTypographyRemoved = applyRemoteSnapshot(editorRef.current, latest.canvasData);
      const rev = typeof latest.canvasRevision === "number" ? latest.canvasRevision : null;
      appliedRevisionRef.current = rev;
      pendingDeltaRef.current = createEmptyPendingDelta();
      if (hadTypographyRemoved) pendingDeltaRef.current.overflowed = true;
      saveQueueRef.current.clearDirty?.();
      setSaveStatus("idle");
      toast.dismiss?.(CONFLICT_TOAST_ID);
      toast.success(t("page.reloadedLatest"));
    } catch {
      toast.error(t("page.loadProjectFailed"));
    }
  }, [onFetchLatestProject, t]);

  const performSave = useCallback(
    async (showToast: boolean, requestId?: string, dirtyOnly = false, forceOverwrite = false) => {
      // Never upload cached preview data (delta OR full snapshot) before authoritative
      // server state has arrived and been reconciled.
      if (isRevalidatingCacheRef.current) {
        if (dirtyOnly) {
          notifyCanvasSaved(requestId);
          return true;
        }
        notifyCanvasSaveError(
          new Error("Canvas is still syncing with server; retry after hydration"),
          requestId,
        );
        return false;
      }
      try {
        let wrote = false;
        await saveQueueRef.current.save(async () => {
          if (!editorRef.current) throw new Error("Canvas editor is not ready");
          if (savedStatusTimerRef.current) clearTimeout(savedStatusTimerRef.current);
          const { document, session } = getSnapshot(editorRef.current.store);

          // Swap out the accumulated delta atomically so edits arriving during the
          // in-flight request accumulate cleanly into the next delta batch.
          const batch = pendingDeltaRef.current;
          pendingDeltaRef.current = createEmptyPendingDelta();
          const deltaCount = batch.added.size + batch.updated.size + batch.removed.size;
          const baseRevision = appliedRevisionRef.current;

          let delta: CanvasDelta | undefined;
          if (
            !forceOverwrite &&
            supportsCanvasDeltaRef.current &&
            !isRevalidatingCacheRef.current &&
            isHydratedRef.current &&
            baseRevision !== null &&
            !batch.overflowed &&
            deltaCount > 0 &&
            deltaCount <= MAX_DELTA_RECORDS
          ) {
            delta = {
              baseRevision,
              schema: document.schema as unknown as Record<string, unknown>,
              ...(batch.added.size > 0 ? { added: Object.fromEntries(batch.added) } : {}),
              ...(batch.updated.size > 0 ? { updated: Object.fromEntries(batch.updated) } : {}),
              ...(batch.removed.size > 0 ? { removed: [...batch.removed] } : {}),
              session,
            };
          }

          wrote = true;
          setSaveStatus("saving");
          try {
            const result = await onSave({
              document,
              session,
              delta,
              ...(!forceOverwrite && supportsCanvasDeltaRef.current && baseRevision !== null
                ? { baseRevision }
                : {}),
              ...(forceOverwrite ? { forceOverwrite: true } : {}),
            });
            if (typeof result?.canvasRevision === "number") {
              // Advance appliedRevisionRef synchronously so the query-cache update from our own
              // save never re-triggers CanvasInner's remote snapshot reconciliation.
              appliedRevisionRef.current = result.canvasRevision;
            }
            toast.dismiss?.(CONFLICT_TOAST_ID);
          } catch (saveError) {
            // Attempt one automatic record-level rebase when a non-overflowed delta conflicts
            // with a concurrent canvas edit from another tab/session.
            if (
              !forceOverwrite &&
              isCanvasRevisionConflict(saveError) &&
              !batch.overflowed &&
              deltaCount > 0 &&
              onFetchLatestProject &&
              editorRef.current
            ) {
              const latest = await onFetchLatestProject().catch(() => null);
              const merged = mergePendingDeltas(batch, pendingDeltaRef.current);
              if (latest && typeof latest.canvasRevision === "number" && !merged.overflowed) {
                pendingDeltaRef.current = createEmptyPendingDelta();
                const rebased = tryRebaseDeltaOntoServer(
                  editorRef.current,
                  latest.canvasData,
                  { document, session },
                  merged,
                );
                if (rebased) {
                  appliedRevisionRef.current = latest.canvasRevision;
                  const { document: rebasedDoc, session: rebasedSession } = getSnapshot(
                    editorRef.current.store,
                  );
                  const rebasedDelta: CanvasDelta = {
                    baseRevision: latest.canvasRevision,
                    schema: rebasedDoc.schema as unknown as Record<string, unknown>,
                    ...(merged.added.size > 0 ? { added: Object.fromEntries(merged.added) } : {}),
                    ...(merged.updated.size > 0
                      ? { updated: Object.fromEntries(merged.updated) }
                      : {}),
                    ...(merged.removed.size > 0 ? { removed: [...merged.removed] } : {}),
                    session: rebasedSession,
                  };
                  try {
                    const retryResult = await onSave({
                      document: rebasedDoc,
                      session: rebasedSession,
                      delta: rebasedDelta,
                      baseRevision: latest.canvasRevision,
                    });
                    if (typeof retryResult?.canvasRevision === "number") {
                      appliedRevisionRef.current = retryResult.canvasRevision;
                    }
                    toast.dismiss?.(CONFLICT_TOAST_ID);
                    return;
                  } catch (retryError) {
                    pendingDeltaRef.current.overflowed = true;
                    throw retryError;
                  }
                }
              }
            }

            // Re-mark overflowed so the next retry sends an authoritative full snapshot.
            pendingDeltaRef.current.overflowed = true;
            throw saveError;
          }
        }, dirtyOnly);
        if (dirtyOnly && !wrote) {
          notifyCanvasSaved(requestId);
          return true;
        }
        setSaveStatus(saveQueueRef.current.isDirty() ? "idle" : "saved");
        notifyCanvasSaved(requestId);
        if (showToast) toast.success(t("page.saveSuccess"));
        savedStatusTimerRef.current = setTimeout(
          () => setSaveStatus((status) => (status === "saved" ? "idle" : status)),
          2000,
        );
        return true;
      } catch (error) {
        setSaveStatus("error");
        if (isCanvasRevisionConflict(error)) {
          toast.error(t("page.saveConflict"), {
            id: CONFLICT_TOAST_ID,
            duration: Number.POSITIVE_INFINITY,
            action: {
              label: t("page.overwriteServer"),
              onClick: () => {
                toast.dismiss?.(CONFLICT_TOAST_ID);
                void performSaveRef.current?.(true, undefined, false, true);
              },
            },
            cancel: {
              label: t("page.reloadLatest"),
              onClick: () => {
                void reloadLatestFromServer();
              },
            },
          });
        } else {
          toast.error(t("page.saveFailed"));
        }
        notifyCanvasSaveError(
          error instanceof Error ? error : new Error("Canvas save failed"),
          requestId,
        );
        return false;
      }
    },
    [onFetchLatestProject, onSave, reloadLatestFromServer, t],
  );
  performSaveRef.current = performSave;

  const handleSave = useCallback(
    (requestId?: string) => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      performSave(true, requestId);
    },
    [performSave],
  );

  const scheduleAutoSave = useCallback(() => {
    if (isRevalidatingCacheRef.current) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      if (!isRevalidatingCacheRef.current && saveQueueRef.current.needsAutoSave()) {
        void performSave(false, undefined, true);
      }
    }, AUTO_SAVE_DELAY);
  }, [performSave]);

  const handleMount = useCallback(
    (editor: Editor) => {
      editorRef.current = editor;
      useAgentStore.getState().setEditor(editor);
      editor.user.updateUserPreferences(getDefaultCanvasUserPreferences(resolvedTheme));
      if (isRevalidatingCacheRef.current) {
        editor.updateInstanceState({ isReadonly: true });
      }
      editor.focus();
      const unsubscribeGroupProtection = registerGroupDeleteProtection(editor);

      const container = editor.getContainer();
      // Sync canvas zoom into CSS custom properties via RAF so MediaLabel & media controls
      // stay zoom-invariant across 100+ shapes with ZERO React re-renders per zoom frame.
      let lastAppliedZoom = -1;
      let zoomRafId = 0;
      const syncZoomVars = () => {
        zoomRafId = 0;
        const zoom = editor.getZoomLevel();
        if (zoom === lastAppliedZoom || !(zoom > 0)) return;
        lastAppliedZoom = zoom;
        const invZoom = 1 / zoom;
        container.style.setProperty("--canvas-zoom", String(zoom));
        container.style.setProperty("--canvas-inv-zoom", String(invZoom));
      };
      syncZoomVars();
      const unsubscribeZoom = editor.store.listen(
        () => {
          if (editor.getZoomLevel() !== lastAppliedZoom && zoomRafId === 0) {
            zoomRafId = requestAnimationFrame(syncZoomVars);
          }
        },
        { scope: "session" },
      );

      const focusOnCanvasInteraction = (event: Event) => {
        const target = event.target;
        if (!(target instanceof Element) || !target.closest(".tl-canvas")) return;
        if (
          target.closest(
            "input, textarea, select, button, a, [role='button'], video[controls], audio[controls]",
          ) ||
          target.closest<HTMLElement>("[contenteditable]")?.isContentEditable
        ) {
          return;
        }
        editor.focus();
      };
      // Restore focus before tldraw handles the event. Trackpad pans emit wheel without a click.
      container.addEventListener("pointerdown", focusOnCanvasInteraction, true);
      container.addEventListener("wheel", focusOnCanvasInteraction, {
        capture: true,
        passive: true,
      });

      const unsubscribeChanges = editor.store.listen(
        (entry) => {
          // Never capture edits or schedule saves while showing an unverified cached preview.
          if (isRevalidatingCacheRef.current) return;
          if (isHydratedRef.current) {
            const pending = pendingDeltaRef.current;
            if (!pending.overflowed) {
              for (const [id, record] of Object.entries(entry.changes.added)) {
                pending.removed.delete(id);
                pending.added.set(id, record);
              }
              for (const [id, [, nextRecord]] of Object.entries(entry.changes.updated)) {
                if (pending.added.has(id)) {
                  pending.added.set(id, nextRecord);
                } else {
                  pending.updated.set(id, nextRecord);
                }
              }
              for (const id of Object.keys(entry.changes.removed)) {
                if (pending.added.has(id)) {
                  pending.added.delete(id);
                } else {
                  pending.updated.delete(id);
                  pending.removed.add(id);
                }
              }
              if (
                pending.added.size + pending.updated.size + pending.removed.size >
                MAX_DELTA_RECORDS
              ) {
                pending.overflowed = true;
              }
            }
          }
          saveQueueRef.current.markDirty();
          scheduleAutoSave();
        },
        { source: "user", scope: "document" },
      );

      const unsubscribeResize = editor.sideEffects.registerAfterCreateHandler("shape", (shape) => {
        if (shape.type !== "image" && shape.type !== "video") return;

        const meta = shape.meta as ImageMeta | undefined;
        const props = shape.props as { w: number; h: number; assetId?: string };
        const { w, h, assetId } = props;

        // Tag drag-drop / paste uploads with a name derived from the file name.
        // Our own create paths (AI generation, drafts) always set meta.source up
        // front, so absence of source identifies tldraw's default upload flow.
        if (!meta?.source && assetId) {
          const asset = editor.getAsset(assetId as TLAssetId);
          const fileName =
            asset && "name" in asset.props ? (asset.props.name as string | undefined) : undefined;
          const fallback =
            shape.type === "video" ? t("actionBar.videoCardName") : t("actionBar.imageCardName");
          editor.updateShape({
            id: shape.id,
            type: shape.type,
            meta: sanitizeSerializableMeta({
              source: "uploaded",
              name: generateNameFromFileName(fileName, fallback),
              originalFileName: fileName,
            }),
          });
        }

        // Only tldraw's native upload flow arrives without a source marker.
        // Persisted and app-created media already have deliberate dimensions.
        if (meta?.source) return;

        // Resize oversized native uploads to fit the max size
        const maxEdge = Math.max(w, h);
        const maxSize =
          shape.type === "video" ? DEFAULT_VIDEO_PLACEHOLDER_BASE_SIZE : DEFAULT_MAX_IMAGE_SIZE;
        if (maxEdge <= maxSize) return;
        const scale = maxSize / maxEdge;
        editor.updateShape({
          id: shape.id,
          type: shape.type,
          props: { w: Math.round(w * scale), h: Math.round(h * scale) },
        });
      });

      // Capture the default 'files' handler before overriding it so we can
      // delegate non-media files (SVG, pdf, etc.) without re-entering our
      // own handler (putExternalContent calls externalContentHandlers[type]
      // directly, so overriding 'files' would cause infinite recursion if we
      // called putExternalContent({ type: 'files', ... }) inside our handler).
      const defaultFilesHandler = (
        editor as unknown as {
          externalContentHandlers: Record<string, ((info: unknown) => Promise<void>) | undefined>;
        }
      ).externalContentHandlers.files;

      editor.registerExternalContentHandler("files", async (info) => {
        await handleExternalFiles(editor, info.files, info.point, async (nonMediaFiles) => {
          if (nonMediaFiles.length > 0 && defaultFilesHandler) {
            await defaultFilesHandler({ ...info, files: nonMediaFiles });
          }
        });
      });

      return () => {
        if (zoomRafId) cancelAnimationFrame(zoomRafId);
        unsubscribeZoom();
        container.removeEventListener("pointerdown", focusOnCanvasInteraction, true);
        container.removeEventListener("wheel", focusOnCanvasInteraction, true);
        unsubscribeChanges();
        unsubscribeResize();
        unsubscribeGroupProtection();
        useAgentStore.getState().setEditor(null);
      };
    },
    [scheduleAutoSave, resolvedTheme, t],
  );

  useEffect(() => {
    editorRef.current?.user.updateUserPreferences(getDefaultCanvasUserPreferences(resolvedTheme));
  }, [resolvedTheme]);

  useEffect(() => {
    return () => {
      useAgentStore.getState().setEditor(null);
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      if (savedStatusTimerRef.current) clearTimeout(savedStatusTimerRef.current);
    };
  }, []);

  useLayoutEffect(() => {
    return onCanvasSaveRequest((requestId, dirtyOnly) => {
      if (isRevalidatingCacheRef.current) {
        // Never mark the editor dirty while displaying an unverified cached preview,
        // and settle wait-callers immediately instead of letting them time out.
        if (dirtyOnly) {
          notifyCanvasSaved(requestId);
        } else {
          notifyCanvasSaveError(
            new Error("Canvas is still syncing with server; retry after hydration"),
            requestId,
          );
        }
        return;
      }
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      if (!dirtyOnly) saveQueueRef.current.markDirty();
      void performSave(false, requestId, dirtyOnly);
    });
  }, [performSave]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const uploadingCount = selectUploadingCount(useAIStore.getState());
      if (uploadingCount > 0 || saveQueueRef.current.isDirty()) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname && saveQueueRef.current.isDirty(),
  );
  const departureRef = useRef({ blocker, performSave });
  departureRef.current = { blocker, performSave };
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    let cancelled = false;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    void saveBeforeCanvasDeparture(
      () => departureRef.current.performSave(false),
      () => saveQueueRef.current.isDirty(),
      () => departureRef.current.blocker.proceed?.(),
      () => departureRef.current.blocker.reset?.(),
      () => !cancelled && departureRef.current.blocker.state === "blocked",
    );
    return () => {
      cancelled = true;
    };
  }, [blocker.state]);

  // Only mount side-effecting canvas subscribers (GenerationTaskSync, CanvasDeliveries,
  // starter/import seeders) after authoritative server state has arrived and reconciled,
  // so background task hydration can never mutate a stale cached preview.
  const isAuthoritativelyHydrated = starterSeedReadyKey === starterSeedKey && !isRevalidatingCache;

  canvasPropsStore = {
    projectId,
    projectName,
    onSave: handleSave,
    onRename,
    isSaving,
    saveStatus,
    emptyStateHydrated: isAuthoritativelyHydrated,
    emptyStateSuppressed:
      Boolean(starterCaseId) ||
      Boolean(initialImportMedia) ||
      Boolean(initialImportPending) ||
      hasInitialPendingGenerationDraft,
    starterCaseId,
    canSeedStarterCase: isAuthoritativelyHydrated,
    onStarterCaseSeeded: onStarterCaseSeeded ?? (() => undefined),
    initialImportMedia,
    onInitialImportMediaHandled: onInitialImportMediaHandled ?? (() => undefined),
    brandBrief,
    brandContext,
    brandBindingStatus,
  };

  const [containerElement, setContainerElement] = useState<HTMLDivElement | null>(null);
  const { theme: canvasBackgroundTheme } = useCanvasBackgroundTheme();
  usePreventBrowserZoom(containerElement);

  const handleStarterSeedReady = useCallback(() => {
    setStarterSeedReadyKey(starterSeedKey);
  }, [starterSeedKey]);

  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1440,
  );
  useEffect(() => {
    const handleResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const isAgentPanelOpen = useAgentStore((s) => s.isOpen);
  const agentPanelWidth = useAgentStore((s) => s.agentPanelWidth);
  const agentPanelSide = useAgentStore((s) => s.agentPanelSide);
  const isAgentMaximized = useAgentStore((s) => s.isMaximized);
  const leftDrawer = useCanvasRailStore((s) => s.leftDrawer);
  const rightDrawer = useCanvasRailStore((s) => s.rightDrawer);
  const effectiveAgentWidth = isAgentMaximized
    ? Math.min(AGENT_PANEL_MAXIMIZED_MAX_WIDTH, Math.max(0, viewportWidth - 24))
    : agentPanelWidth;
  const canvasBackgroundStyle = {
    "--canvas-background": canvasBackgroundTheme.background,
    "--canvas-dot": canvasBackgroundTheme.dot,
    "--agent-dock-inset": `${isAgentPanelOpen && agentPanelSide === "left" ? effectiveAgentWidth : 0}px`,
    "--agent-right-dock-inset": `${isAgentPanelOpen && agentPanelSide === "right" ? effectiveAgentWidth : 0}px`,
    "--left-resource-inset": `${leftDrawer ? LEFT_RESOURCE_DRAWER_WIDTH : 0}px`,
    "--right-drawer-inset": `${rightDrawer ? RIGHT_DRAWER_WIDTH : 0}px`,
  } as CSSProperties;

  return (
    <CanvasMediaProvider projectKey={projectId}>
      <div
        ref={setContainerElement}
        data-release-campaign-ready
        className="berryon-workflow-canvas relative h-full w-full"
        style={canvasBackgroundStyle}
      >
        <Tldraw
          overrides={canvasLayerOverrides}
          assetUrls={canvasAssetUrls}
          shapeUtils={canvasShapeUtils}
          tools={customTools}
          options={TLDRAW_OPTIONS}
          components={TLDRAW_COMPONENTS}
          onMount={handleMount}
        >
          <CanvasMediaPreviewHost />
          <CanvasInner
            key={starterSeedKey}
            canvasData={canvasData}
            canvasRevision={canvasRevision}
            isRevalidatingCache={isRevalidatingCache}
            appliedRevisionRef={appliedRevisionRef}
            canApplyRemoteRevision={canApplyRemoteRevision}
            onSnapshotApplied={handleSnapshotApplied}
            onStarterSeedReady={handleStarterSeedReady}
          />
          {deliverablesEnabled && isAuthoritativelyHydrated && (
            <CanvasDeliveries projectId={projectId} />
          )}
          {isAuthoritativelyHydrated && <GenerationTaskSync projectId={projectId} />}
        </Tldraw>
        <ChatPanel
          canvasReady={starterSeedReadyKey === starterSeedKey}
          onInitialDraftHandled={handleInitialPendingDraftHandled}
          header={
            <CanvasProjectMenu
              variant="embedded"
              projectName={projectName}
              onRename={onRename}
              onSave={handleSave}
              isSaving={isSaving}
              saveStatus={saveStatus}
            />
          }
          composerAccessory={
            <BrandKitChip
              projectId={projectId}
              brandBrief={brandBrief}
              brandBindingStatus={brandBindingStatus}
            />
          }
        />
      </div>
    </CanvasMediaProvider>
  );
}
