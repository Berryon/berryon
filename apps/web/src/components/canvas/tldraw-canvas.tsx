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
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { usePreventBrowserZoom } from "@/hooks/use-prevent-browser-zoom";
import { onCanvasSaveRequest, requestCanvasSave } from "@/lib/canvas-events";
import { migrateVideoShapes } from "@/lib/canvas-migration";
import {
  DEFAULT_MAX_IMAGE_SIZE,
  type ImageMeta,
  createImageAssetStoreWithUpload,
} from "@/lib/image-assets";
import { CHARACTER_CARD_TYPE } from "@/lib/shapes/character-card/character-card-types";
import { CharacterCardShapeUtil } from "@/lib/shapes/character-card/character-card-util";
import { ScriptShapeUtil } from "@/lib/shapes/script/script-util";
import { StoryboardCardShapeUtil } from "@/lib/shapes/storyboard-card/storyboard-card-util";
import { StoryboardTableShapeUtil } from "@/lib/shapes/storyboard-table/storyboard-table-util";
import { BerryonVideoShapeUtil } from "@/lib/video-shape-util";
import { useTheme } from "@/providers/theme-provider";
import { useAgentStore } from "@/stores/use-agent-store";
import { selectUploadingCount, useAIStore } from "@/stores/use-ai-store";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { BottomFallbackBar } from "./bottom-fallback-bar";
import { CanvasTopBar } from "./canvas-top-bar";
import { CharacterCardToolbar } from "./character-card-toolbar";
import { ChatPanel } from "./chat-panel";
import { FloatingActionBar } from "./floating-action-bar";
import { FloatingToolbar } from "./floating-toolbar";
import { GeneratingOverlay } from "./generating-overlay";
import { InpaintingOverlay } from "./inpainting-overlay";
import { PickRefImageOverlay } from "./pick-ref-image-overlay";
import { ScriptToolbar } from "./script-toolbar";
import { StoryboardCardFloatingBar } from "./storyboard-card-floating-bar";
import { StoryboardSelectionToolbar } from "./storyboard-selection-toolbar";
import { StoryboardTableFloatingBar } from "./storyboard-table-floating-bar";
import { UploadingOverlay } from "./uploading-overlay";

const AUTO_SAVE_DELAY = 2000;

interface TldrawCanvasProps {
  projectId: string;
  projectName: string;
  canvasData?: unknown;
  onSave: (data: { document: unknown; session: unknown }) => Promise<void>;
  isSaving: boolean;
}

type SaveStatus = "idle" | "saving" | "saved";

let canvasPropsStore: {
  projectId: string;
  projectName: string;
  onSave: () => void;
  isSaving: boolean;
  saveStatus: SaveStatus;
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

function InFrontOfTheCanvas() {
  const props = canvasPropsStore;

  return (
    <>
      <FloatingToolbar />
      <CharacterCardToolbar />
      <ScriptToolbar />
      <StoryboardSelectionToolbar />
      <StoryboardCardFloatingBar />
      <StoryboardTableFloatingBar />
      <FloatingActionBar />
      <BottomFallbackBar />
      <GeneratingOverlay />
      <InpaintingOverlay />
      <PickRefImageOverlay />
      <UploadingOverlay />
      <CanvasTopBar
        projectName={props?.projectName ?? ""}
        onSave={props?.onSave}
        isSaving={props?.isSaving ?? false}
        saveStatus={props?.saveStatus ?? "idle"}
      />
    </>
  );
}

function VerticalToolbar() {
  return <DefaultToolbar orientation="vertical" />;
}

// biome-ignore format: compact null panel config
const hiddenPanels = { StylePanel: null, MainMenu: null, PageMenu: null, ActionsMenu: null, HelpMenu: null, QuickActions: null, DebugMenu: null, DebugPanel: null, MenuPanel: null, TopPanel: null, SharePanel: null, ImageToolbar: null, VideoToolbar: null } satisfies Partial<TLUiComponents>;
const uiComponents: Partial<TLUiComponents> = { Toolbar: VerticalToolbar, ...hiddenPanels };

// Custom shape utils
const customShapeUtils = [
  BerryonVideoShapeUtil,
  CharacterCardShapeUtil,
  ScriptShapeUtil,
  StoryboardCardShapeUtil,
  StoryboardTableShapeUtil,
];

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
  const { resolvedTheme } = useTheme();
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");

  const assetStore = useMemo(
    () =>
      createImageAssetStoreWithUpload(async (file) => {
        const result = await uploadImage(file, "");
        requestCanvasSave();
        return { r2Url: result.r2Url, id: result.id };
      }),
    [uploadImage],
  );
  const editorRef = useRef<Editor | null>(null);
  const hasUnsavedChangesRef = useRef(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setProjectId(projectId);
  }, [projectId, setProjectId]);

  const performSave = useCallback(
    async (showToast: boolean) => {
      if (!editorRef.current) return;
      setSaveStatus("saving");
      try {
        const { document, session } = getSnapshot(editorRef.current.store);
        await onSave({ document, session });
        hasUnsavedChangesRef.current = false;
        setSaveStatus("saved");
        if (showToast) toast.success("保存成功");
        savedStatusTimerRef.current = setTimeout(() => setSaveStatus("idle"), 2000);
      } catch {
        setSaveStatus("idle");
      }
    },
    [onSave],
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
      editor.user.updateUserPreferences({ colorScheme: resolvedTheme });

      const unsubscribeChanges = editor.store.listen(
        () => {
          hasUnsavedChangesRef.current = true;
          scheduleAutoSave();
        },
        { source: "user", scope: "document" },
      );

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
    [scheduleAutoSave, resolvedTheme],
  );

  useEffect(() => {
    editorRef.current?.user.updateUserPreferences({ colorScheme: resolvedTheme });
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

  canvasPropsStore = { projectId, projectName, onSave: handleSave, isSaving, saveStatus };

  const containerRef = useRef<HTMLDivElement>(null);
  usePreventBrowserZoom(containerRef);

  return (
    <div ref={containerRef} className="relative h-full w-full">
      <Tldraw
        shapeUtils={customShapeUtils}
        assets={assetStore}
        components={{ InFrontOfTheCanvas, ...uiComponents }}
        onMount={handleMount}
      >
        <CanvasInner canvasData={canvasData} onSave={onSave} />
      </Tldraw>
      <ChatPanel />
    </div>
  );
}
