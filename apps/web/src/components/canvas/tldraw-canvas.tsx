import {
  type Editor,
  type TLAssetId,
  type TLUiComponents,
  Tldraw,
  getSnapshot,
  loadSnapshot,
  useEditor,
} from "tldraw";
import "tldraw/tldraw.css";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { usePreventBrowserZoom } from "@/hooks/use-prevent-browser-zoom";
import { onCanvasSaveRequest } from "@/lib/canvas-events";
import { migrateVideoShapes } from "@/lib/canvas-migration";
import { handleExternalFiles } from "@/lib/canvas-upload-handler";
import { generateNameFromFileName } from "@/lib/card-name-utils";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { DEFAULT_MAX_IMAGE_SIZE, type ImageMeta } from "@/lib/image-assets";
import { BerryonImageShapeUtil } from "@/lib/image-shape-util";
import { ScriptShapeUtil } from "@/lib/shapes/script/script-util";
import { StickyNoteTool } from "@/lib/shapes/sticky-note/sticky-note-tool";
import { StickyNoteShapeUtil } from "@/lib/shapes/sticky-note/sticky-note-util";
import { StoryboardTableShapeUtil } from "@/lib/shapes/storyboard-table/storyboard-table-util";
import { BerryonVideoShapeUtil } from "@/lib/video-shape-util";
import { useTheme } from "@/providers/theme-provider";
import { useAgentStore } from "@/stores/use-agent-store";
import { selectUploadingCount, useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import type { BrandBrief, BrandContext } from "@repo/shared";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AutoGenerateOnMount } from "./auto-generate-on-mount";
import { CanvasAssetDialog } from "./canvas-asset-dialog";
import { CanvasContextMenu } from "./canvas-context-menu";
import { CanvasNavigationPanel } from "./canvas-navigation-panel";
import { CanvasOnboardingGuide } from "./canvas-onboarding-guide";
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
import { ShapeInfoButton } from "./shape-info-button";
import { ShapeStyleToolbar } from "./shape-style-toolbar";
import { StickyNoteToolbar } from "./sticky-note/sticky-note-toolbar";
import { StoryboardTableFloatingBar } from "./storyboard-table-floating-bar";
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
  showOnboarding?: boolean;
  starterCaseId?: string | null;
  onStarterCaseSeeded?: () => void;
  brandBrief?: (BrandBrief & { status: "ready" }) | null;
  brandContext?: BrandContext | null;
}

type SaveStatus = "idle" | "saving" | "saved";

let canvasPropsStore: {
  projectId: string;
  projectName: string;
  onSave: () => void;
  onRename?: (newName: string) => void;
  isSaving: boolean;
  saveStatus: SaveStatus;
  showOnboarding: boolean;
  onDismissOnboarding: () => void;
  starterCaseId: string | null;
  onStarterCaseSeeded: () => void;
  brandBrief: (BrandBrief & { status: "ready" }) | null;
  brandContext: BrandContext | null;
} | null = null;

function CanvasEventHandler() {
  const editor = useEditor();
  const { cancelUpload } = useAIStore();
  useKeyboardShortcuts(editor);

  useEffect(() => {
    const unsubscribe = editor.store.listen(
      (entry) => {
        for (const record of Object.values(entry.changes.removed)) {
          if (record.typeName === "shape" && "meta" in record) {
            const meta = record.meta as unknown as ImageMeta;
            if (meta?.source === "uploading" && meta.uploadTaskId) {
              cancelUpload(meta.uploadTaskId);
            }
          }
        }
      },
      { source: "user", scope: "document" },
    );
    return unsubscribe;
  }, [editor, cancelUpload]);

  useEffect(() => {
    function syncSelection() {
      const ids = editor.getSelectedShapeIds();
      if (ids.length === 0) {
        useAgentStore.getState().setSelectedShapeInfo(null);
        return;
      }
      const items: import("@/stores/use-agent-store").SelectedShapeItem[] = [];
      for (const id of ids) {
        const shape = editor.getShape(id);
        if (!shape) continue;
        const item: import("@/stores/use-agent-store").SelectedShapeItem = {
          id: shape.id,
          type: shape.type,
          label: shape.type,
        };
        // Resolve thumbnail URL based on shape type
        if (shape.type === "image" || shape.type === "video") {
          const assetId = (shape.props as { assetId?: string }).assetId;
          if (assetId) {
            const asset = editor.getAsset(assetId as any);
            if (asset && "props" in asset) {
              item.thumbnailUrl = (asset.props as { src?: string }).src ?? undefined;
            }
          }
          const meta = shape.meta as ImageMeta | undefined;
          if (meta?.name) {
            item.label = meta.name;
          }
        } else if (shape.type === "storyboard-table") {
          const props = shape.props as { characters?: Array<{ thumbnailUrl?: string }> };
          item.thumbnailUrl = props.characters?.[0]?.thumbnailUrl ?? undefined;
        }
        items.push(item);
      }
      useAgentStore.getState().setSelectedShapeInfo({ count: ids.length, items });
    }
    syncSelection();
    const unsub = editor.store.listen(syncSelection, { source: "user", scope: "session" });
    return unsub;
  }, [editor]);

  return null;
}

function InFrontOfTheCanvas() {
  const props = canvasPropsStore;

  return (
    <>
      {props?.projectId ? <GenerationTaskSync projectId={props.projectId} /> : null}
      <AutoGenerateOnMount />
      <CanvasStarterCaseSeeder
        starterCaseId={props?.starterCaseId}
        onSeeded={props?.onStarterCaseSeeded}
      />
      <CanvasRailToolbar />
      <ShapeStyleToolbar />
      <CropAwareCanvasTools projectId={props?.projectId} />
      <ShapeInfoButton />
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
      />
      <CanvasOnboardingGuide
        visible={props?.showOnboarding ?? false}
        onClose={props?.onDismissOnboarding ?? (() => undefined)}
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
  BerryonImageShapeUtil,
  BerryonVideoShapeUtil,
  ScriptShapeUtil,
  StoryboardTableShapeUtil,
  StickyNoteShapeUtil,
];

const customTools = [StickyNoteTool];

function isValidSnapshot(data: unknown): data is { document: unknown } {
  return (
    data !== null &&
    typeof data === "object" &&
    "document" in data &&
    data.document !== null &&
    typeof data.document === "object"
  );
}

function CanvasInner({
  canvasData,
  onSave,
}: {
  canvasData?: unknown;
  onSave: (data: { document: unknown; session: unknown }) => Promise<void>;
}) {
  const editor = useEditor();
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    if (!hasLoadedRef.current && isValidSnapshot(canvasData)) {
      try {
        loadSnapshot(editor.store, canvasData as Parameters<typeof loadSnapshot>[1]);
        hasLoadedRef.current = true;
        migrateVideoShapes(editor);
        // @ts-expect-error -- history.clear() is protected in tldraw types but needed here
        editor.history.clear();
      } catch (e) {
        console.error("Failed to load canvas data:", e);
      }
    }
  }, [editor, canvasData]);

  useEffect(() => {
    const handleSave = async () => {
      const { document, session } = getSnapshot(editor.store);
      await onSave({ document, session });
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
      const modifier = isMac ? e.metaKey : e.ctrlKey;
      if (modifier && e.key === "s") {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editor, onSave]);

  return <CanvasEventHandler />;
}

export function TldrawCanvas({
  projectId,
  projectName,
  canvasData,
  onSave,
  onRename,
  isSaving,
  showOnboarding = false,
  starterCaseId = null,
  onStarterCaseSeeded,
  brandBrief = null,
  brandContext = null,
}: TldrawCanvasProps) {
  const { setProjectId } = useAIStore();
  const hasPendingGenerationDraft = useAIStore((state) => state.pendingGenerationDraft !== null);
  const setGenerationTaskProjectId = useGenerationTaskStore((state) => state.setProjectId);
  const { resolvedTheme } = useTheme();
  const { t } = useTranslation("canvas");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");

  const editorRef = useRef<Editor | null>(null);
  const hasUnsavedChangesRef = useRef(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isOnboardingVisible, setIsOnboardingVisible] = useState(showOnboarding);

  useLayoutEffect(() => {
    setGenerationTaskProjectId(projectId);
    setProjectId(projectId);
  }, [projectId, setGenerationTaskProjectId, setProjectId]);

  // Open chat panel by default for new projects (no canvas data yet)
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally run once on mount only
  useEffect(() => {
    if (!canvasData && !hasPendingGenerationDraft) {
      useAgentStore.getState().openPanel();
    }
  }, []);

  useEffect(() => {
    setIsOnboardingVisible(showOnboarding);
  }, [showOnboarding]);

  const performSave = useCallback(
    async (showToast: boolean) => {
      if (!editorRef.current) return;
      setSaveStatus("saving");
      try {
        const { document, session } = getSnapshot(editorRef.current.store);
        await onSave({ document, session });
        hasUnsavedChangesRef.current = false;
        setSaveStatus("saved");
        if (showToast) toast.success(t("page.saveSuccess"));
        savedStatusTimerRef.current = setTimeout(() => setSaveStatus("idle"), 2000);
      } catch {
        setSaveStatus("idle");
      }
    },
    [onSave, t],
  );

  const handleSave = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    performSave(true);
  }, [performSave]);

  const scheduleAutoSave = useCallback(() => {
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      if (hasUnsavedChangesRef.current) performSave(false);
    }, AUTO_SAVE_DELAY);
  }, [performSave]);

  const handleMount = useCallback(
    (editor: Editor) => {
      editorRef.current = editor;
      useAgentStore.getState().setEditor(editor);
      editor.user.updateUserPreferences(getDefaultCanvasUserPreferences(resolvedTheme));

      const unsubscribeChanges = editor.store.listen(
        () => {
          hasUnsavedChangesRef.current = true;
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

        // Resize oversized shapes to fit the max size
        const maxEdge = Math.max(w, h);
        if (maxEdge <= DEFAULT_MAX_IMAGE_SIZE) return;
        if (meta?.source === "generating" || meta?.source === "decomposing") return;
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
        unsubscribeChanges();
        unsubscribeResize();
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

  useEffect(() => {
    return onCanvasSaveRequest(() => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      performSave(false);
    });
  }, [performSave]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const uploadingCount = selectUploadingCount(useAIStore.getState());
      if (uploadingCount > 0) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  canvasPropsStore = {
    projectId,
    projectName,
    onSave: handleSave,
    onRename,
    isSaving,
    saveStatus,
    showOnboarding: isOnboardingVisible,
    onDismissOnboarding: () => setIsOnboardingVisible(false),
    starterCaseId,
    onStarterCaseSeeded: onStarterCaseSeeded ?? (() => undefined),
    brandBrief,
    brandContext,
  };

  const [containerElement, setContainerElement] = useState<HTMLDivElement | null>(null);
  usePreventBrowserZoom(containerElement);

  return (
    <div ref={setContainerElement} className="berryon-workflow-canvas relative h-full w-full">
      <Tldraw
        shapeUtils={customShapeUtils}
        tools={customTools}
        options={{ createTextOnCanvasDoubleClick: false }}
        components={{ InFrontOfTheCanvas, ...tldrawErrorComponents, ...uiComponents }}
        onMount={handleMount}
      >
        <CanvasInner canvasData={canvasData} onSave={onSave} />
      </Tldraw>
      <ChatPanel brandContext={brandContext} />
    </div>
  );
}
