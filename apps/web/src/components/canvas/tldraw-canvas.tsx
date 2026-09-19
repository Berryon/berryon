import { type Editor, getSnapshot, type TLAssetId, type TLUiComponents, Tldraw } from "tldraw";
import { LoadingScreen } from "@/components/loading-screen";
import { BerryonTextShapeUtil } from "@/lib/shapes/text/berryon-text-util";
import { VectorBoxShapeUtil } from "@/lib/shapes/vector-box";
import { canvasLayerOverrides } from "./canvas-layer-overrides";
import "tldraw/tldraw.css";
import { type BrandBrief, type BrandContext, getBrandFont } from "@repo/shared";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useBlocker } from "react-router";
import { toast } from "sonner";
import { usePreventBrowserZoom } from "@/hooks/use-prevent-browser-zoom";
import type { BrandBindingStatus } from "@/lib/brand-brief";
import { notifyCanvasSaved, notifyCanvasSaveError, onCanvasSaveRequest } from "@/lib/canvas-events";
import { registerGroupDeleteProtection } from "@/lib/canvas-layer-actions";
import { createCanvasSaveQueue, saveBeforeCanvasDeparture } from "@/lib/canvas-save-queue";
import { handleExternalFiles } from "@/lib/canvas-upload-handler";
import { generateNameFromFileName } from "@/lib/card-name-utils";
import { BerryonFrameShapeUtil } from "@/lib/frame-shape-util";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { DEFAULT_MAX_IMAGE_SIZE, type ImageMeta } from "@/lib/image-assets";
import { BerryonImageShapeUtil } from "@/lib/image-shape-util";
import { hasPendingGenerationDraft } from "@/lib/pending-generation-draft-storage";
import { ScriptShapeUtil } from "@/lib/shapes/script/script-util";
import { StickyNoteTool } from "@/lib/shapes/sticky-note/sticky-note-tool";
import { StickyNoteShapeUtil } from "@/lib/shapes/sticky-note/sticky-note-util";
import { StoryboardTableShapeUtil } from "@/lib/shapes/storyboard-table/storyboard-table-util";
import { BerryonVideoShapeUtil } from "@/lib/video-shape-util";
import { useTheme } from "@/providers/theme-provider";
import { useAgentStore } from "@/stores/use-agent-store";
import { selectUploadingCount, useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { CanvasAssetDialog } from "./canvas-asset-dialog";
import { useCanvasBackgroundTheme } from "./canvas-background-themes";
import { CanvasContextMenu } from "./canvas-context-menu";
import { CanvasEmptyState } from "./canvas-empty-state";
import {
  CanvasImportMediaSeeder,
  type InitialCanvasImportMedia,
} from "./canvas-import-media-seeder";
import { CanvasInner } from "./canvas-inner";
import { CanvasNavigationPanel } from "./canvas-navigation-panel";
import { CanvasRailToolbar } from "./canvas-rail-toolbar";
import { CanvasStarterCaseSeeder } from "./canvas-starter-case-seeder";
import { CanvasTopBar } from "./canvas-top-bar";
import { getDefaultCanvasUserPreferences } from "./canvas-user-preferences";
import { ChatPanel } from "./chat-panel";
import { CropAwareCanvasTools } from "./crop-aware-canvas-tools";
import { GeneratingOverlay } from "./generating-overlay";
import { GenerationTaskSync } from "./generation-task-sync";
import { InpaintingOverlay } from "./inpainting-overlay";
import { PickRefImageOverlay } from "./pick-ref-image-overlay";
import { ScriptToolbar } from "./script-toolbar";
import { ShapeStyleToolbar } from "./shape-style-toolbar";
import { StickyNoteToolbar } from "./sticky-note/sticky-note-toolbar";
import { StoryboardTableFloatingBar } from "./storyboard-table-floating-bar";
import { TextSelectionToolbar } from "./text-selection-toolbar";
import { tldrawErrorComponents } from "./tldraw-error-fallbacks";
import { UploadingOverlay } from "./uploading-overlay";

const AUTO_SAVE_DELAY = 2000;

interface TldrawCanvasProps {
  projectId: string;
  projectName: string;
  canvasData?: unknown;
  onSave: (data: { document: unknown; session: unknown }) => Promise<void>;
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
      {props?.projectId ? <GenerationTaskSync projectId={props.projectId} /> : null}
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
      <CropAwareCanvasTools projectId={props?.projectId} />
      <ScriptToolbar />
      <StickyNoteToolbar />
      <StoryboardTableFloatingBar />
      <GeneratingOverlay />
      <InpaintingOverlay />
      <PickRefImageOverlay />
      <UploadingOverlay />
      <CanvasAssetDialog />
      <CanvasTopBar
        projectId={props?.projectId ?? ""}
        projectName={props?.projectName ?? ""}
        onRename={props?.onRename}
        onSave={props?.onSave}
        isSaving={props?.isSaving ?? false}
        saveStatus={props?.saveStatus ?? "idle"}
        brandBrief={props?.brandBrief ?? null}
        brandBindingStatus={props?.brandBindingStatus ?? "checking"}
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

// Custom shape utils
const customShapeUtils = [
  VectorBoxShapeUtil,
  BerryonFrameShapeUtil,
  BerryonTextShapeUtil,
  BerryonImageShapeUtil,
  BerryonVideoShapeUtil,
  ScriptShapeUtil,
  StoryboardTableShapeUtil,
  StickyNoteShapeUtil,
];

const customTools = [StickyNoteTool];

const canvasFontUrl = getBrandFont("noto-sans-sc")!.url;
const canvasAssetUrls = {
  fonts: {
    tldraw_draw: canvasFontUrl,
    tldraw_draw_bold: canvasFontUrl,
    tldraw_draw_italic: canvasFontUrl,
    tldraw_draw_italic_bold: canvasFontUrl,
    tldraw_mono: canvasFontUrl,
    tldraw_mono_bold: canvasFontUrl,
    tldraw_mono_italic: canvasFontUrl,
    tldraw_mono_italic_bold: canvasFontUrl,
    tldraw_sans: canvasFontUrl,
    tldraw_sans_bold: canvasFontUrl,
    tldraw_sans_italic: canvasFontUrl,
    tldraw_sans_italic_bold: canvasFontUrl,
    tldraw_serif: canvasFontUrl,
    tldraw_serif_bold: canvasFontUrl,
    tldraw_serif_italic: canvasFontUrl,
    tldraw_serif_italic_bold: canvasFontUrl,
  },
};

export function TldrawCanvas({
  projectId,
  projectName,
  canvasData,
  onSave,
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
  const { setProjectId } = useAIStore();
  const setGenerationTaskProjectId = useGenerationTaskStore((state) => state.setProjectId);
  const { resolvedTheme } = useTheme();
  // Descendant namespace loading must suspend before tldraw mounts. Suspending its
  // effect-created editor during initialization can repeatedly recreate the store.
  const { t } = useTranslation(["canvas", "projects", "starterCases", "assets", "brandKits"]);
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

  useLayoutEffect(() => {
    setGenerationTaskProjectId(projectId);
    setProjectId(projectId);
    useAgentStore.getState().openPanel();
  }, [projectId, setGenerationTaskProjectId, setProjectId]);

  const handleInitialPendingDraftHandled = useCallback(() => {
    setHasInitialPendingGenerationDraft(false);
  }, []);

  const performSave = useCallback(
    async (showToast: boolean, requestId?: string) => {
      if (savedStatusTimerRef.current) clearTimeout(savedStatusTimerRef.current);
      try {
        await saveQueueRef.current.save(async () => {
          if (!editorRef.current) throw new Error("Canvas editor is not ready");
          const { document, session } = getSnapshot(editorRef.current.store);
          setSaveStatus("saving");
          await onSave({ document, session });
        });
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
        toast.error(t("page.saveFailed"));
        notifyCanvasSaveError(
          error instanceof Error ? error : new Error("Canvas save failed"),
          requestId,
        );
        return false;
      }
    },
    [onSave, t],
  );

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
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      if (saveQueueRef.current.isDirty()) void performSave(false);
    }, AUTO_SAVE_DELAY);
  }, [performSave]);

  const handleMount = useCallback(
    (editor: Editor) => {
      editorRef.current = editor;
      useAgentStore.getState().setEditor(editor);
      editor.user.updateUserPreferences(getDefaultCanvasUserPreferences(resolvedTheme));
      editor.focus();
      const unsubscribeGroupProtection = registerGroupDeleteProtection(editor);

      const container = editor.getContainer();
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
        () => {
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
        if (maxEdge <= DEFAULT_MAX_IMAGE_SIZE) return;
        const scale = DEFAULT_MAX_IMAGE_SIZE / maxEdge;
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
    return onCanvasSaveRequest((requestId) => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      saveQueueRef.current.markDirty();
      void performSave(false, requestId);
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
  const departureRef = useRef(false);
  useEffect(() => {
    if (blocker.state !== "blocked" || departureRef.current) return;
    departureRef.current = true;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    void saveBeforeCanvasDeparture(
      () => performSave(false),
      () => saveQueueRef.current.isDirty(),
      blocker.proceed,
      blocker.reset,
    ).finally(() => {
      departureRef.current = false;
    });
  }, [blocker, performSave]);

  canvasPropsStore = {
    projectId,
    projectName,
    onSave: handleSave,
    onRename,
    isSaving,
    saveStatus,
    emptyStateHydrated: starterSeedReadyKey === starterSeedKey,
    emptyStateSuppressed:
      Boolean(starterCaseId) ||
      Boolean(initialImportMedia) ||
      Boolean(initialImportPending) ||
      hasInitialPendingGenerationDraft,
    starterCaseId,
    canSeedStarterCase: starterSeedReadyKey === starterSeedKey,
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

  const canvasBackgroundStyle = {
    "--canvas-background": canvasBackgroundTheme.background,
    "--canvas-dot": canvasBackgroundTheme.dot,
  } as CSSProperties;

  return (
    <div
      ref={setContainerElement}
      data-release-campaign-ready
      className="berryon-workflow-canvas relative h-full w-full"
      style={canvasBackgroundStyle}
    >
      <Tldraw
        overrides={canvasLayerOverrides}
        assetUrls={canvasAssetUrls}
        shapeUtils={customShapeUtils}
        tools={customTools}
        options={{ createTextOnCanvasDoubleClick: false }}
        components={{
          InFrontOfTheCanvas,
          LoadingScreen,
          ...tldrawErrorComponents,
          ...uiComponents,
        }}
        onMount={handleMount}
      >
        <CanvasInner
          key={starterSeedKey}
          canvasData={canvasData}
          onStarterSeedReady={() => setStarterSeedReadyKey(starterSeedKey)}
        />
      </Tldraw>
      <ChatPanel
        canvasReady={starterSeedReadyKey === starterSeedKey}
        onInitialDraftHandled={handleInitialPendingDraftHandled}
      />
    </div>
  );
}
