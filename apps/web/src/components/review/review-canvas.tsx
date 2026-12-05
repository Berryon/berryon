import type { CSSProperties, ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Editor, loadSnapshot, type TLUiComponents, Tldraw, useEditor } from "tldraw";
import "tldraw/tldraw.css";
import { useCanvasBackgroundTheme } from "@/components/canvas/canvas-background-themes";
import { CanvasMediaProvider } from "@/components/canvas/canvas-media-preview";
import { CanvasMediaPreviewHost } from "@/components/canvas/canvas-media-preview-host";
import { CanvasNavigationPanel } from "@/components/canvas/canvas-navigation-panel";
import { getDefaultCanvasUserPreferences } from "@/components/canvas/canvas-user-preferences";
import { ReadonlyMediaToolbar } from "@/components/canvas/readonly-media-toolbar";
import { canvasAssetUrls, canvasShapeUtils } from "@/components/canvas/tldraw-config";
import { tldrawErrorComponents } from "@/components/canvas/tldraw-error-fallbacks";
import { LoadingScreen } from "@/components/loading-screen";
import { usePreventBrowserZoom } from "@/hooks/use-prevent-browser-zoom";
import { useTheme } from "@/providers/theme-provider";
import { createReviewDocumentSnapshot } from "./review-document";

export interface ReviewCanvasProps {
  document: unknown;
  revision: string;
  onEditor?: (editor: Editor) => void;
  children?: ReactNode;
}

// biome-ignore format: compact null panel config
const reviewUiComponents = { StylePanel: null, MainMenu: null, PageMenu: null, ActionsMenu: null, HelpMenu: null, QuickActions: null, HelperButtons: null, DebugMenu: null, DebugPanel: null, MenuPanel: null, TopPanel: null, SharePanel: null, ImageToolbar: null, VideoToolbar: null, Toolbar: null, RichTextToolbar: null, KeyboardShortcutsDialog: null, ContextMenu: null, NavigationPanel: CanvasNavigationPanel } satisfies Partial<TLUiComponents>;

function ReviewDocument({ document, revision }: { document: unknown; revision: string }) {
  const editor = useEditor();
  const updateRef = useRef({ document, revision });
  const [loadError, setLoadError] = useState<Error | null>(null);
  updateRef.current = { document, revision };

  useEffect(() => {
    const update = updateRef.current;
    if (update.revision !== revision) return;
    const snapshot = createReviewDocumentSnapshot(update.document);
    if (!snapshot) return;

    try {
      loadSnapshot(editor.store, snapshot);
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error : new Error("Failed to load review canvas"));
    }
  }, [editor, revision]);

  if (loadError) throw loadError;
  return null;
}

export function ReviewCanvas({ document, revision, onEditor, children }: ReviewCanvasProps) {
  const { resolvedTheme } = useTheme();
  const { theme: canvasBackgroundTheme } = useCanvasBackgroundTheme();
  const editorRef = useRef<Editor | null>(null);
  const [containerElement, setContainerElement] = useState<HTMLDivElement | null>(null);
  usePreventBrowserZoom(containerElement);

  const handleMount = useCallback(
    (editor: Editor) => {
      editorRef.current = editor;
      editor.updateInstanceState({ isReadonly: true });
      editor.user.updateUserPreferences(getDefaultCanvasUserPreferences(resolvedTheme));
      onEditor?.(editor);
    },
    [onEditor, resolvedTheme],
  );

  useEffect(() => {
    editorRef.current?.user.updateUserPreferences(getDefaultCanvasUserPreferences(resolvedTheme));
  }, [resolvedTheme]);

  useEffect(
    () => () => {
      editorRef.current = null;
    },
    [],
  );

  const canvasBackgroundStyle = {
    "--canvas-background": canvasBackgroundTheme.background,
    "--canvas-dot": canvasBackgroundTheme.dot,
  } as CSSProperties;

  return (
    <CanvasMediaProvider projectKey={revision}>
      <div
        ref={setContainerElement}
        className="berryon-workflow-canvas relative h-full w-full"
        style={canvasBackgroundStyle}
      >
        <Tldraw
          assetUrls={canvasAssetUrls}
          shapeUtils={canvasShapeUtils}
          options={{ createTextOnCanvasDoubleClick: false }}
          components={{
            LoadingScreen,
            ...tldrawErrorComponents,
            ...reviewUiComponents,
          }}
          onMount={handleMount}
        >
          <ReviewDocument document={document} revision={revision} />
          <CanvasMediaPreviewHost />
          <ReadonlyMediaToolbar />
        </Tldraw>
        {children}
      </div>
    </CanvasMediaProvider>
  );
}
