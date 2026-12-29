import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { type TLImageShape, type TLShapeId, type TLVideoShape, useEditor } from "tldraw";
import { env } from "@/env";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import type { ImageMeta } from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { ShapeDebugPopover } from "./shape-debug-popover";
import { InfoPopover } from "./toolbar-info-popover";

type InfoShape = TLImageShape | TLVideoShape;

function isLocalDebugHost() {
  if (env.VITE_SELF_HOST_MODE && !import.meta.env?.DEV) return false;
  if (typeof window === "undefined") return false;
  const { hostname } = window.location;
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "127.0.0.1" ||
    hostname === "::1"
  );
}

// Info button anchored to the top-left corner of the currently selected
// image/video shape. Clicking it opens a view-mode info panel that broadcasts
// `infoShapeId` on the AI store; the floating toolbar and action bar watch
// that flag and hide so the info panel owns the screen.
export function ShapeInfoButton() {
  const editor = useEditor();
  const { data: session } = useSession();
  const userId = session?.user.id;
  const infoShapeId = useAIStore((s) => s.infoShapeId);
  const openInfoPanel = useAIStore((s) => s.openInfoPanel);
  const closeInfoPanel = useAIStore((s) => s.closeInfoPanel);

  const [shapeId, setShapeId] = useState<string | null>(null);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [scale, setScale] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const isLocalhost = isLocalDebugHost();

  const { data: adminData } = useQuery({
    queryKey: adminQueryKeys.check(userId),
    queryFn: async () => {
      const res = await api.api.admin.check.$get();
      const json = await res.json();
      if (!json.success) return { isAdmin: false };
      return json.data;
    },
    enabled: !isLocalhost && Boolean(userId),
    retry: false,
    staleTime: 60_000,
  });

  // Only poll dragging state while an image/video shape is selected.
  useEffect(() => {
    if (!shapeId) {
      setIsDragging(false);
      return;
    }
    const checkDragging = () => {
      const next = editor.inputs.isDragging;
      setIsDragging((prev) => (prev === next ? prev : next));
    };
    checkDragging();
    const interval = setInterval(checkDragging, 50);
    return () => clearInterval(interval);
  }, [editor, shapeId]);

  const updatePosition = useCallback(() => {
    const selected = editor.getSelectedShapes();
    const shape = selected[0];
    if (selected.length !== 1 || (shape.type !== "image" && shape.type !== "video")) {
      setShapeId((prev) => (prev === null ? prev : null));
      setPosition((prev) => (prev === null ? prev : null));
      return;
    }
    setShapeId((prev) => (prev === shape.id ? prev : shape.id));
    const bounds = editor.getShapePageBounds(shape.id);
    if (!bounds) return;
    const topLeft = editor.pageToScreen({ x: bounds.x, y: bounds.y });
    const topRight = editor.pageToScreen({ x: bounds.x + bounds.w, y: bounds.y });
    setPosition((prev) =>
      prev && prev.x === topLeft.x && prev.y === topLeft.y ? prev : { x: topLeft.x, y: topLeft.y },
    );

    // Scale the info button so its footprint on the shape stays roughly
    // constant across zoom levels. Below the hide threshold we signal with
    // scale=0 and the render path bails.
    const shapeScreenWidth = topRight.x - topLeft.x;
    const HIDE_BELOW = 80;
    const FULL_ABOVE = 200;
    const BUTTON_SIZE = 32;
    const MIN_SCALE = 20 / BUTTON_SIZE;
    let nextScale: number;
    if (shapeScreenWidth < HIDE_BELOW) {
      nextScale = 0;
    } else if (shapeScreenWidth >= FULL_ABOVE) {
      nextScale = 1;
    } else {
      const targetPx = shapeScreenWidth * 0.16;
      nextScale = Math.max(MIN_SCALE, Math.min(1, targetPx / BUTTON_SIZE));
    }
    setScale((prev) => (prev === nextScale ? prev : nextScale));
  }, [editor]);

  useEffect(() => {
    updatePosition();
    const dispose = editor.store.listen(() => updatePosition());
    return () => dispose();
  }, [editor, updatePosition]);

  // When the selected shape changes (including deselect), close any open info
  // panel — otherwise the panel would float over nothing.
  useEffect(() => {
    if (infoShapeId && shapeId !== infoShapeId) {
      closeInfoPanel();
    }
  }, [shapeId, infoShapeId, closeInfoPanel]);

  // Esc closes view mode.
  useEffect(() => {
    if (!infoShapeId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeInfoPanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [infoShapeId, closeInfoPanel]);

  const getShape = (): InfoShape | null => {
    if (!shapeId) return null;
    const shape = editor.getShape(shapeId as TLShapeId);
    if (!shape || (shape.type !== "image" && shape.type !== "video")) return null;
    return shape as InfoShape;
  };

  const shape = getShape();
  if (!shape || !position || isDragging) return null;

  const meta = (shape.meta as unknown as ImageMeta) || null;
  // Hide during placeholder states to avoid showing empty info.
  const isPlaceholderState =
    meta?.source === "draft" || meta?.source === "generating" || meta?.source === "decomposing";
  const showDebug = isLocalhost || adminData?.isAdmin === true;
  if (isPlaceholderState && !showDebug) {
    return null;
  }

  const isVideo = shape.type === "video";
  const canShowInfo = !isPlaceholderState;
  const showInfo = canShowInfo && infoShapeId === shapeId;

  // When the panel is open, force full size — the user explicitly engaged with
  // it, and a readable panel matters more than preserving the shape's surface.
  // Otherwise, honor the computed scale; scale=0 means "shape too small, hide".
  const effectiveScale = showInfo ? 1 : scale;
  if (effectiveScale === 0) return null;

  return (
    <div
      className="pointer-events-auto fixed"
      style={{
        // Anchored inside the shape's top-left corner (original position).
        left: position.x + 8,
        top: position.y + 8,
        transform: `scale(${effectiveScale})`,
        transformOrigin: "top left",
        // Low by default; bumped up when the info panel is open so it sits
        // above the canvas chrome (toolbars/action bar are hidden in that mode
        // anyway, but a high z protects against overlap with anything else).
        zIndex: showInfo ? 300 : 40,
      }}
    >
      <div className="flex items-start gap-1.5">
        {canShowInfo ? (
          <InfoPopover
            meta={meta}
            isVideo={isVideo}
            showInfo={showInfo}
            onToggle={() => {
              if (showInfo) closeInfoPanel();
              else openInfoPanel(shape.id);
            }}
            onClose={closeInfoPanel}
            placement="left"
          />
        ) : null}
        {showDebug ? <ShapeDebugPopover shape={shape} /> : null}
      </div>
    </div>
  );
}
