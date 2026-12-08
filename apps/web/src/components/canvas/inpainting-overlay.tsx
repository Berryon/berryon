import { MinusIcon, PlusIcon, XIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type TLShapeId, useEditor } from "tldraw";
import { useAIStore } from "@/stores/use-ai-store";

// Default brush size
const DEFAULT_BRUSH_SIZE = 30;
const MIN_BRUSH_SIZE = 5;
const MAX_BRUSH_SIZE = 100;

interface Point {
  x: number;
  y: number;
}

export function InpaintingOverlay() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const editMode = useAIStore((s) => s.editMode);
  const inpaintTarget = useAIStore((s) => s.inpaintTarget);
  const exitInpaintMode = useAIStore((s) => s.exitInpaintMode);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [brushSize, setBrushSize] = useState(DEFAULT_BRUSH_SIZE);
  const [isDrawing, setIsDrawing] = useState(false);
  const [lastPoint, setLastPoint] = useState<Point | null>(null);

  // ImageIcon bounds in screen coordinates
  const [imageBounds, setImageBounds] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  // Update image bounds when editor state changes
  useEffect(() => {
    if (editMode !== "inpaint" || !inpaintTarget) {
      setImageBounds(null);
      return;
    }

    const updateBounds = () => {
      const shape = editor.getShape(inpaintTarget.shapeId as TLShapeId);
      if (!shape) return;

      const bounds = editor.getShapePageBounds(shape.id);
      if (!bounds) return;

      // Convert page bounds to screen bounds
      const screenPoint = editor.pageToScreen({ x: bounds.x, y: bounds.y });
      const screenEndPoint = editor.pageToScreen({
        x: bounds.x + bounds.w,
        y: bounds.y + bounds.h,
      });

      setImageBounds({
        x: screenPoint.x,
        y: screenPoint.y,
        width: screenEndPoint.x - screenPoint.x,
        height: screenEndPoint.y - screenPoint.y,
      });
    };

    updateBounds();

    // Listen for camera changes
    const unsubscribe = editor.store.listen(updateBounds, {
      scope: "document",
      source: "user",
    });

    return () => unsubscribe();
  }, [editor, editMode, inpaintTarget]);

  // Initialize canvas when bounds change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imageBounds) return;

    canvas.width = imageBounds.width;
    canvas.height = imageBounds.height;

    // Clear canvas
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, [imageBounds]);

  // Draw on canvas
  const drawLine = useCallback(
    (from: Point, to: Point) => {
      const canvas = canvasRef.current;
      if (!canvas || !imageBounds) return;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Draw with red semi-transparent color for preview
      ctx.strokeStyle = "rgba(255, 0, 0, 0.5)";
      ctx.fillStyle = "rgba(255, 0, 0, 0.5)";
      ctx.lineWidth = brushSize;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();

      // Draw circle at point for smoother appearance
      ctx.beginPath();
      ctx.arc(to.x, to.y, brushSize / 2, 0, Math.PI * 2);
      ctx.fill();
    },
    [brushSize, imageBounds],
  );

  // Mouse event handlers
  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!imageBounds) return;

      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      const point = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };

      setIsDrawing(true);
      setLastPoint(point);

      // Draw a dot at the starting point
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "rgba(255, 0, 0, 0.5)";
          ctx.beginPath();
          ctx.arc(point.x, point.y, brushSize / 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    [imageBounds, brushSize],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!isDrawing || !lastPoint || !imageBounds) return;

      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      const point = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };

      drawLine(lastPoint, point);
      setLastPoint(point);
    },
    [isDrawing, lastPoint, imageBounds, drawLine],
  );

  const handleMouseUp = useCallback(() => {
    setIsDrawing(false);
    setLastPoint(null);
  }, []);

  // Export mask as base64 (white on black), scaled to original image dimensions
  const exportMask = useCallback(async (): Promise<Blob | null> => {
    const canvas = canvasRef.current;
    if (!canvas || !imageBounds || !inpaintTarget) return null;

    // Get original image pixel dimensions from the asset (not shape — shape w/h changes on resize)
    const shape = editor.getShape(inpaintTarget.shapeId as TLShapeId);
    if (!shape) return null;
    const shapeProps = shape.props as { assetId?: string; w?: number; h?: number };
    let origW = canvas.width;
    let origH = canvas.height;
    if (shapeProps.assetId) {
      const asset = editor.getAsset(shapeProps.assetId as any);
      if (asset?.props.w && asset.props.h) {
        origW = asset.props.w;
        origH = asset.props.h;
      }
    }

    // Create mask canvas at original image dimensions
    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = origW;
    maskCanvas.height = origH;

    const ctx = maskCanvas.getContext("2d");
    if (!ctx) return null;

    // Fill with black (areas to keep)
    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, origW, origH);

    // Scale and draw the painted mask as white
    // First, create a temp canvas with white-on-transparent from the drawing
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = canvas.width;
    tempCanvas.height = canvas.height;
    const tempCtx = tempCanvas.getContext("2d");
    if (!tempCtx) return null;

    const originalCtx = canvas.getContext("2d");
    if (!originalCtx) return null;

    const imageData = originalCtx.getImageData(0, 0, canvas.width, canvas.height);
    const maskData = tempCtx.createImageData(canvas.width, canvas.height);
    let hasPaint = false;
    for (let i = 0; i < imageData.data.length; i += 4) {
      if (imageData.data[i + 3] > 0) {
        hasPaint = true;
        maskData.data[i] = 255; // R
        maskData.data[i + 1] = 255; // G
        maskData.data[i + 2] = 255; // B
        maskData.data[i + 3] = 255; // A
      }
    }
    // No strokes yet: report "no mask" so a 1-click eraser never submits an empty edit.
    if (!hasPaint) return null;
    tempCtx.putImageData(maskData, 0, 0);

    // Draw scaled to original dimensions
    ctx.drawImage(tempCanvas, 0, 0, origW, origH);

    return new Promise<Blob | null>((resolve) => maskCanvas.toBlob(resolve, "image/png"));
  }, [editor, imageBounds, inpaintTarget]);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (editMode !== "inpaint") return;

      if (e.key === "Escape") {
        exitInpaintMode();
      } else if (e.key === "[") {
        setBrushSize((s) => Math.max(MIN_BRUSH_SIZE, s - 5));
      } else if (e.key === "]") {
        setBrushSize((s) => Math.min(MAX_BRUSH_SIZE, s + 5));
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editMode, exitInpaintMode]);

  // Expose exportMask function via ref or store
  useEffect(() => {
    // Store the export function in window for access from BottomPromptPanel
    // This is a simple approach; could also use a ref or context
    (
      window as unknown as { __exportInpaintMask?: () => Promise<Blob | null> }
    ).__exportInpaintMask = exportMask;

    return () => {
      (
        window as unknown as { __exportInpaintMask?: () => Promise<Blob | null> }
      ).__exportInpaintMask = undefined;
    };
  }, [exportMask]);

  // Don't render if not in inpaint mode
  if (editMode !== "inpaint" || !inpaintTarget || !imageBounds) {
    return null;
  }

  return (
    <>
      {/* Semi-transparent overlay for the entire canvas */}
      <div className="pointer-events-none fixed inset-0 z-150 bg-black/35" />

      {/* Drawing canvas positioned over the image */}
      <div
        className="pointer-events-auto fixed z-151"
        style={{
          left: imageBounds.x,
          top: imageBounds.y,
          width: imageBounds.width,
          height: imageBounds.height,
        }}
      >
        <canvas
          ref={canvasRef}
          className="pointer-events-auto cursor-crosshair"
          style={{ width: "100%", height: "100%" }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        />
      </div>

      {/* Brush size controls */}
      <div className="pointer-events-auto fixed left-4 top-1/2 z-200 flex -translate-y-1/2 flex-col items-center gap-2 rounded-[12px] border border-border/80 bg-popover/75 backdrop-blur-md p-2.5 md:left-[calc(var(--agent-dock-inset,0px)+1rem)]">
        <button
          type="button"
          onClick={() => setBrushSize((s) => Math.min(MAX_BRUSH_SIZE, s + 5))}
          className="flex h-8 w-8 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          title={t("inpaintingOverlay.increaseBrush")}
        >
          <PlusIcon className="h-4 w-4" />
        </button>

        <div className="flex h-10 w-10 items-center justify-center">
          <div
            className="rounded-full bg-[#fb7185]/60"
            style={{
              width: Math.min(brushSize, 40),
              height: Math.min(brushSize, 40),
            }}
          />
        </div>

        <span className="text-xs text-muted-foreground">{brushSize}px</span>

        <button
          type="button"
          onClick={() => setBrushSize((s) => Math.max(MIN_BRUSH_SIZE, s - 5))}
          className="flex h-8 w-8 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          title={t("inpaintingOverlay.decreaseBrush")}
        >
          <MinusIcon className="h-4 w-4" />
        </button>
      </div>

      {/* Instructions and cancel button */}
      <div className="pointer-events-auto fixed left-1/2 top-4 z-200 flex -translate-x-1/2 items-center gap-4 rounded-full border border-border/80 bg-popover/75 backdrop-blur-md px-4 py-2.5">
        <span className="text-sm text-muted-foreground">{t("inpaintingOverlay.instruction")}</span>
        <button
          type="button"
          onClick={exitInpaintMode}
          className="flex items-center gap-1.5 rounded-full bg-muted/65 px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-accent"
        >
          <XIcon className="h-4 w-4" />
          {t("inpaintingOverlay.cancel")}
        </button>
      </div>
    </>
  );
}
