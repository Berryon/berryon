import {
  DefaultToolbar,
  type Editor,
  type TLUiComponents,
  Tldraw,
  getSnapshot,
  loadSnapshot,
  useEditor,
} from "tldraw";
import "tldraw/tldraw.css";
import { Button } from "@/components/ui/button";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { usePreventBrowserZoom } from "@/hooks/use-prevent-browser-zoom";
import { onCanvasSaveRequest, requestCanvasSave } from "@/lib/canvas-events";
import { migrateVideoShapes } from "@/lib/canvas-migration";
import {
  DEFAULT_MAX_IMAGE_SIZE,
  type ImageMeta,
  createImageAssetStoreWithUpload,
} from "@/lib/image-assets";
import { ROUTES } from "@/lib/routes";
import { CHARACTER_CARD_TYPE } from "@/lib/shapes/character-card/character-card-types";
import { CharacterCardShapeUtil } from "@/lib/shapes/character-card/character-card-util";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { ScriptShapeUtil } from "@/lib/shapes/script/script-util";
import { STORYBOARD_CARD_TYPE } from "@/lib/shapes/storyboard-card/storyboard-card-types";
import { StoryboardCardShapeUtil } from "@/lib/shapes/storyboard-card/storyboard-card-util";
import { BerryonVideoShapeUtil } from "@/lib/video-shape-util";
import { useAgentStore } from "@/stores/use-agent-store";
import { selectUploadingCount, useAIStore } from "@/stores/use-ai-store";
import { ArrowLeft, Check, Film, Loader2, Save, ScrollText, UserPlus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { BottomFallbackBar } from "./bottom-fallback-bar";
import { ChatPanel } from "./chat-panel";
import { FloatingActionBar } from "./floating-action-bar";

// Auto-save debounce delay in milliseconds
const AUTO_SAVE_DELAY = 2000;
import { CharacterCardToolbar } from "./character-card-toolbar";
import { FloatingToolbar } from "./floating-toolbar";
import { FrameToolbar } from "./frame-toolbar";
import { GeneratingOverlay } from "./generating-overlay";
import { InpaintingOverlay } from "./inpainting-overlay";
import { ScriptToolbar } from "./script-toolbar";
import { UploadingOverlay } from "./uploading-overlay";

interface TldrawCanvasProps {
  projectId: string;
  projectName: string;
  canvasData?: unknown;
  onSave: (data: { document: unknown; session: unknown }) => Promise<void>;
  isSaving: boolean;
}

// Save status for UI feedback
type SaveStatus = "idle" | "saving" | "saved";

// Store for passing props to InFrontOfTheCanvas
let canvasPropsStore: {
  projectId: string;
  projectName: string;
  onSave: () => void;
  isSaving: boolean;
  saveStatus: SaveStatus;
} | null = null;

// Component to handle keyboard shortcuts, upload cleanup, and selection sync
function CanvasEventHandler() {
  const editor = useEditor();
  const { cancelUpload } = useAIStore();
  useKeyboardShortcuts(editor);

  // Listen for shape deletions to cancel upload tasks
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

  // Sync selection state to agent store for ChatPanel
  useEffect(() => {
    function syncSelection() {
      const ids = editor.getSelectedShapeIds();
      if (ids.length === 0) {
        useAgentStore.getState().setSelectedShapeInfo(null);
        return;
      }
      const labels: string[] = [];
      for (const id of ids) {
        const shape = editor.getShape(id);
        if (!shape) continue;
        if (shape.type === CHARACTER_CARD_TYPE) {
          labels.push((shape.props as { name?: string }).name || "未命名");
        } else {
          labels.push(shape.type);
        }
      }
      useAgentStore.getState().setSelectedShapeInfo({ count: ids.length, labels });
    }
    syncSelection();
    const unsub = editor.store.listen(syncSelection, { source: "user", scope: "session" });
    return unsub;
  }, [editor]);

  return null;
}

// Helper to create a shape centered in the current viewport
function createShapeAtCenter(editor: ReturnType<typeof useEditor>, type: string, dx = 0, dy = 0) {
  const center = editor.screenToPage(editor.getViewportScreenCenter());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  editor.createShape({ type: type as any, x: center.x + dx, y: center.y + dy });
}

// Component rendered in front of the canvas (highest z-index)
function InFrontOfTheCanvas() {
  const props = canvasPropsStore;
  const editor = useEditor();

  return (
    <>
      <FloatingToolbar />
      <CharacterCardToolbar />
      <ScriptToolbar />
      {props?.projectId && <FrameToolbar projectId={props.projectId} />}
      <FloatingActionBar />
      <BottomFallbackBar />
      <GeneratingOverlay />
      <InpaintingOverlay />
      <UploadingOverlay />
      {/* Top Bar - positioned at top left */}
      {/* Note: pointer-events-auto is needed because tldraw's InFrontOfTheCanvas has pointer-events: none */}
      <div className="pointer-events-auto fixed left-4 top-4 z-[300] flex items-center gap-2">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="border-border bg-card shadow-sm hover:bg-muted"
        >
          <Link to={ROUTES.PROJECTS}>
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            返回
          </Link>
        </Button>
        <div className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-medium shadow-sm">
          {props?.projectName}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={props?.onSave}
          disabled={props?.isSaving || props?.saveStatus === "saving"}
          className="border-border bg-card shadow-sm hover:bg-muted"
        >
          {props?.saveStatus === "saving" ? (
            <>
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              保存中
            </>
          ) : props?.saveStatus === "saved" ? (
            <>
              <Check className="mr-1.5 h-4 w-4 text-[#22C55E]" />
              已保存
            </>
          ) : (
            <>
              <Save className="mr-1.5 h-4 w-4" />
              保存
            </>
          )}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => createShapeAtCenter(editor, CHARACTER_CARD_TYPE, -120, -160)}
          className="border-border bg-card shadow-sm hover:bg-muted"
        >
          <UserPlus className="mr-1.5 h-4 w-4" />
          角色卡
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => createShapeAtCenter(editor, SCRIPT_SHAPE_TYPE, -200, -160)}
          className="border-border bg-card shadow-sm hover:bg-muted"
        >
          <ScrollText className="mr-1.5 h-4 w-4" />
          脚本
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => createShapeAtCenter(editor, STORYBOARD_CARD_TYPE, -400, -240)}
          className="border-border bg-card shadow-sm hover:bg-muted"
        >
          <Film className="mr-1.5 h-4 w-4" />
          分镜
        </Button>
      </div>
    </>
  );
}

const uiComponents: Partial<TLUiComponents> = {
  Toolbar: () => <DefaultToolbar orientation="vertical" />,
  StylePanel: null,
  MainMenu: null,
  PageMenu: null,
  ActionsMenu: null,
  HelpMenu: null,
  QuickActions: null,
  DebugMenu: null,
  DebugPanel: null,
  MenuPanel: null,
  TopPanel: null,
  SharePanel: null,
  // Hide native image/video toolbars (we have custom FloatingToolbar)
  ImageToolbar: null,
  VideoToolbar: null,
};

// Custom shape utils (replaces default VideoShapeUtil with our own + CharacterCard)
const customShapeUtils = [
  BerryonVideoShapeUtil,
  CharacterCardShapeUtil,
  ScriptShapeUtil,
  StoryboardCardShapeUtil,
];

// Check if canvasData has valid snapshot format
function isValidSnapshot(data: unknown): data is { document: unknown } {
  return (
    data !== null &&
    typeof data === "object" &&
    "document" in data &&
    data.document !== null &&
    typeof data.document === "object"
  );
}

// Inner component that has access to the editor
function CanvasInner({
  canvasData,
  onSave,
}: {
  canvasData?: unknown;
  onSave: (data: { document: unknown; session: unknown }) => Promise<void>;
}) {
  const editor = useEditor();
  const hasLoadedRef = useRef(false);

  // Load canvas data on mount
  useEffect(() => {
    if (!hasLoadedRef.current && isValidSnapshot(canvasData)) {
      try {
        loadSnapshot(editor.store, canvasData as Parameters<typeof loadSnapshot>[1]);
        hasLoadedRef.current = true;

        // Migrate legacy video shapes (image shapes with mediaType=video → video shapes)
        migrateVideoShapes(editor);

        // Clear undo history so Cmd+Z doesn't undo the entire snapshot load
        // @ts-expect-error -- history.clear() is protected in tldraw types but needed here
        editor.history.clear();
      } catch (e) {
        console.error("Failed to load canvas data:", e);
      }
    }
  }, [editor, canvasData]);

  // Expose save function
  useEffect(() => {
    const handleSave = async () => {
      const { document, session } = getSnapshot(editor.store);
      await onSave({ document, session });
    };

    // Listen for Cmd/Ctrl + S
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

// Default minimap to expanded (tldraw defaults to collapsed)
if (typeof window !== "undefined" && localStorage.getItem("minimap") === null) {
  localStorage.setItem("minimap", JSON.stringify(false));
}

export function TldrawCanvas({
  projectId,
  projectName,
  canvasData,
  onSave,
  isSaving,
}: TldrawCanvasProps) {
  const { setProjectId, uploadImage } = useAIStore();
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");

  // Create asset store with R2 upload support
  // This integrates with tldraw's native drag-and-drop
  const assetStore = useMemo(
    () =>
      createImageAssetStoreWithUpload(async (file) => {
        const result = await uploadImage(file, "");
        // Trigger save after upload completes
        requestCanvasSave();
        return { r2Url: result.r2Url, id: result.id };
      }),
    [uploadImage],
  );
  const editorRef = useRef<Editor | null>(null);
  const hasUnsavedChangesRef = useRef(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Set project ID for AI store
  useEffect(() => {
    setProjectId(projectId);
  }, [projectId, setProjectId]);

  // Internal save function (silent, for auto-save)
  const performSave = useCallback(
    async (showToast: boolean) => {
      if (!editorRef.current) return;

      setSaveStatus("saving");
      try {
        const { document, session } = getSnapshot(editorRef.current.store);
        await onSave({ document, session });
        hasUnsavedChangesRef.current = false;
        setSaveStatus("saved");

        // Show toast only for manual save
        if (showToast) {
          toast.success("保存成功");
        }

        // Reset status after 2 seconds
        savedStatusTimerRef.current = setTimeout(() => {
          setSaveStatus("idle");
        }, 2000);
      } catch {
        setSaveStatus("idle");
        // Error toast is handled by the mutation for manual save
      }
    },
    [onSave],
  );

  // Manual save handler (with toast)
  const handleSave = useCallback(() => {
    // Clear any pending auto-save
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

      const unsubscribeChanges = editor.store.listen(
        () => {
          hasUnsavedChangesRef.current = true;
          scheduleAutoSave();
        },
        { source: "user", scope: "document" },
      );

      // Auto-resize large images/videos dropped onto canvas
      const unsubscribeResize = editor.sideEffects.registerAfterCreateHandler("shape", (shape) => {
        if (shape.type !== "image" && shape.type !== "video") return;
        const { w, h } = (shape as { props: { w: number; h: number } }).props;
        const maxEdge = Math.max(w, h);
        if (maxEdge <= DEFAULT_MAX_IMAGE_SIZE) return;
        if ((shape.meta as ImageMeta | undefined)?.source === "generating") return;
        const scale = DEFAULT_MAX_IMAGE_SIZE / maxEdge;
        editor.updateShape({
          id: shape.id,
          type: shape.type,
          props: { w: Math.round(w * scale), h: Math.round(h * scale) },
        });
      });

      return () => {
        unsubscribeChanges();
        unsubscribeResize();
        useAgentStore.getState().setEditor(null);
      };
    },
    [scheduleAutoSave],
  );

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      useAgentStore.getState().setEditor(null);
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
      if (savedStatusTimerRef.current) {
        clearTimeout(savedStatusTimerRef.current);
      }
    };
  }, []);

  // Subscribe to external save requests (from upload complete, AI generation, etc.)
  useEffect(() => {
    return onCanvasSaveRequest(() => {
      // Clear any pending auto-save to avoid duplicate saves
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      performSave(false);
    });
  }, [performSave]);

  // Warn if uploads in progress before unload
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      // Check for uploads in progress - warn user
      const uploadingCount = selectUploadingCount(useAIStore.getState());
      if (uploadingCount > 0) {
        e.preventDefault();
        e.returnValue = "";
      }
      // Note: auto-save handles saving changes, no need for sendBeacon
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // Update props store for InFrontOfTheCanvas
  canvasPropsStore = {
    projectId,
    projectName,
    onSave: handleSave,
    isSaving,
    saveStatus,
  };

  const containerRef = useRef<HTMLDivElement>(null);
  usePreventBrowserZoom(containerRef);

  return (
    <div ref={containerRef} className="relative h-full w-full">
      <Tldraw
        shapeUtils={customShapeUtils}
        assets={assetStore}
        components={{
          InFrontOfTheCanvas: InFrontOfTheCanvas,
          ...uiComponents,
        }}
        onMount={handleMount}
      >
        <CanvasInner canvasData={canvasData} onSave={onSave} />
      </Tldraw>
      <ChatPanel />
    </div>
  );
}
