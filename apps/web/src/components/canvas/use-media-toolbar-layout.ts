import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  type Editor,
  type TLImageShape,
  type TLShapeId,
  type TLVideoShape,
  useValue,
} from "tldraw";
import type { ImageMeta } from "@/lib/image-assets";
import { getSelectionTools } from "@/lib/selection-tools";
import { AGENT_PANEL_MAXIMIZED_MAX_WIDTH, useAgentStore } from "@/stores/use-agent-store";
import {
  LEFT_RESOURCE_DRAWER_WIDTH,
  RIGHT_DRAWER_WIDTH,
  useCanvasRailStore,
} from "@/stores/use-canvas-rail-store";
import { getToolbarSafeViewport } from "./floating-action-bar-utils";
import { getImageToolbarPosition, MEDIA_LABEL_HEIGHT } from "./image-toolbar-position";

type ToolbarShape = TLImageShape | TLVideoShape;
/**
 * Canvas viewport minus the docked Agent panel (either side), the left resource drawer and
 * the right drawer, mirroring `--agent-dock-inset`, `--agent-right-dock-inset`,
 * `--left-resource-inset` and `--right-drawer-inset`.
 */
export function useDockSafeViewport(editor: Editor) {
  const agentOpen = useAgentStore((s) => s.isOpen);
  const agentWidth = useAgentStore((s) => s.agentPanelWidth);
  const agentSide = useAgentStore((s) => s.agentPanelSide);
  const agentMaximized = useAgentStore((s) => s.isMaximized);
  const leftDrawer = useCanvasRailStore((s) => s.leftDrawer);
  const rightDrawer = useCanvasRailStore((s) => s.rightDrawer);
  const canvas = useValue("dock safe canvas viewport", () => {
    const bounds = editor.getViewportScreenBounds();
    return { x: bounds.x, y: bounds.y, w: bounds.w, h: bounds.h };
  }, [editor]);
  return getToolbarSafeViewport(canvas, {
    agentOpen,
    agentWidth: agentMaximized
      ? Math.min(AGENT_PANEL_MAXIMIZED_MAX_WIDTH, Math.max(0, canvas.w - 24))
      : agentWidth,
    agentSide,
    leftDrawerWidth: leftDrawer ? LEFT_RESOURCE_DRAWER_WIDTH : 0,
    rightDrawerWidth: rightDrawer ? RIGHT_DRAWER_WIDTH : 0,
  });
}

export function useMediaToolbarLayout(editor: Editor) {
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [selectedMediaShapes, setSelectedMediaShapes] = useState<ToolbarShape[]>([]);
  const [toolbarPosition, setToolbarPosition] = useState<{ x: number; y: number } | null>(null);
  const toolbarObserverRef = useRef<ResizeObserver | null>(null);
  // Side drawers and the docked Agent panel overlay the canvas; keep the toolbar clear of all of them.
  const dockSafeViewport = useDockSafeViewport(editor);
  const [toolbarSize, setToolbarSize] = useState({ width: 380, height: 40 });
  const [topBarBottom, setTopBarBottom] = useState(0);
  // Subscribe only to the boolean threshold (< 0.5) so continuous zooming never re-renders the toolbar.
  const isZoomCompact = useValue("media toolbar zoom compact", () => editor.getZoomLevel() < 0.5, [
    editor,
  ]);

  const setToolbarElement = useCallback((element: HTMLDivElement | null) => {
    toolbarObserverRef.current?.disconnect();
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const { width, height } = element.getBoundingClientRect();
      setToolbarSize((current) =>
        current.width === width && current.height === height ? current : { width, height },
      );
    });
    observer.observe(element);
    toolbarObserverRef.current = observer;
  }, []);

  useLayoutEffect(() => {
    const topBar = document.querySelector<HTMLElement>("[data-canvas-top-bar]");
    if (!topBar) return;
    const updateBottom = () => {
      const bounds = topBar.getBoundingClientRect();
      setTopBarBottom(bounds.height > 0 ? bounds.bottom : 0);
    };
    const observer = new ResizeObserver(updateBottom);
    observer.observe(topBar);
    window.addEventListener("resize", updateBottom);
    updateBottom();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateBottom);
    };
  }, []);

  const updateSelection = useCallback(() => {
    const selectedShapes = editor.getSelectedShapes();

    // Fast path: when nothing is selected or selection is not pure media, bail out with
    // referential stability so pointer moves / panning never trigger React re-renders.
    if (selectedShapes.length === 0 || getSelectionTools(selectedShapes) !== "media") {
      setSelectedMediaShapes((prev) => (prev.length === 0 ? prev : []));
      setSelectedImageId((prev) => (prev === null ? prev : null));
      setToolbarPosition((prev) => (prev === null ? prev : null));
      return;
    }

    const mediaShapes = selectedShapes.filter(
      (s) => s.type === "image" || s.type === "video",
    ) as ToolbarShape[];

    setSelectedMediaShapes((prev) => {
      if (prev.length === mediaShapes.length && prev.every((s, i) => s === mediaShapes[i])) {
        return prev;
      }
      return mediaShapes;
    });

    const commitPosition = (next: { x: number; y: number } | null) => {
      setToolbarPosition((prev) => {
        if (prev === next) return prev;
        if (prev && next && prev.x === next.x && prev.y === next.y) return prev;
        return next;
      });
    };

    if (mediaShapes.length === 1) {
      const shape = mediaShapes[0];
      setSelectedImageId((prev) => (prev === shape.id ? prev : shape.id));

      const bounds = editor.getShapePageBounds(shape.id);
      if (bounds) {
        const screenPoint = editor.pageToScreen({ x: bounds.x + bounds.w / 2, y: bounds.y });
        commitPosition({
          x: screenPoint.x,
          y: screenPoint.y - 60,
        });
      }
    } else if (mediaShapes.length > 1) {
      setSelectedImageId((prev) => (prev === null ? prev : null));
      const selectionBounds = editor.getSelectionPageBounds();
      if (selectionBounds) {
        const screenPoint = editor.pageToScreen({
          x: selectionBounds.x + selectionBounds.w / 2,
          y: selectionBounds.y,
        });
        commitPosition({
          x: screenPoint.x,
          y: screenPoint.y - 60,
        });
      }
    } else {
      setSelectedImageId((prev) => (prev === null ? prev : null));
      commitPosition(null);
    }
  }, [editor]);

  useEffect(() => {
    updateSelection();
    const dispose = editor.store.listen(() => updateSelection());
    return () => dispose();
  }, [editor, updateSelection]);

  const getSelectedShape = (): ToolbarShape | null => {
    if (!selectedImageId) return null;
    const shape = editor.getShape(selectedImageId as TLShapeId);
    if (!shape || (shape.type !== "image" && shape.type !== "video")) return null;
    return shape as ToolbarShape;
  };

  const getSelectedAssetUrl = (): string | null => {
    const shape = getSelectedShape();
    if (!shape) return null;
    const assetId = shape.props.assetId;
    if (!assetId) return null;
    const asset = editor.getAsset(assetId);
    if (!asset) return null;
    return asset.props.src || null;
  };

  const getSelectedImageMeta = (): ImageMeta | null => {
    const shape = getSelectedShape();
    if (!shape) return null;
    return (shape.meta as unknown as ImageMeta) || null;
  };

  const isMultiSelect = selectedMediaShapes.length > 1;
  const currentMeta = getSelectedImageMeta();
  const isUploading = currentMeta?.source === "uploading";
  const isVideo = getSelectedShape()?.type === "video";
  const viewport = dockSafeViewport;
  const compact = viewport.w < (isVideo ? 600 : 920) || isZoomCompact;
  const selectedBounds = selectedImageId
    ? editor.getShapePageBounds(selectedImageId as TLShapeId)
    : null;
  const screenTopLeft = selectedBounds
    ? editor.pageToScreen({ x: selectedBounds.x, y: selectedBounds.y })
    : null;
  const screenBottomRight = selectedBounds
    ? editor.pageToScreen({
        x: selectedBounds.x + selectedBounds.w,
        y: selectedBounds.y + selectedBounds.h,
      })
    : null;
  const singlePosition =
    screenTopLeft && screenBottomRight
      ? getImageToolbarPosition(
          {
            left: screenTopLeft.x,
            top: screenTopLeft.y,
            right: screenBottomRight.x,
            bottom: screenBottomRight.y,
          },
          viewport,
          toolbarSize,
          topBarBottom,
          currentMeta?.name ? MEDIA_LABEL_HEIGHT : 0,
        )
      : null;

  return {
    selectedImageId,
    selectedMediaShapes,
    toolbarPosition,
    setToolbarElement,
    getSelectedShape,
    getSelectedAssetUrl,
    getSelectedImageMeta,
    isMultiSelect,
    currentMeta,
    isUploading,
    isVideo,
    viewport,
    compact,
    singlePosition,
  };
}
