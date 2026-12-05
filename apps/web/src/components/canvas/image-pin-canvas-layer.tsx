import { MAX_AGENT_MESSAGE_PINS, MAX_AGENT_PINNED_IMAGES, type TouchEditArea } from "@repo/shared";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { stopEventPropagation, type TLShapeId, useEditor, useValue } from "tldraw";
import {
  imagePointToLocal,
  localToImagePoint,
  pageToLocal,
  screenToPage,
} from "@/lib/image-pin-geometry";
import { cn } from "@/lib/utils";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import {
  type ComposerPinAttrs,
  createComposerPinId,
  useComposerPins,
} from "@/stores/use-composer-pins";
import { ImagePinPopover } from "./image-pin-popover";
import { getShapePinGeometry, type ShapePinGeometry } from "./image-pin-shape";
import { recognizePinObject } from "./touch-edit-recognition";

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

function hasAreaBox(area: TouchEditArea | undefined): area is TouchEditArea {
  return Boolean(area && area.x2 - area.x1 >= 0.015 && area.y2 - area.y1 >= 0.015);
}

/**
 * Page-space Touch Edit layer for image pins, boxes, and lassos.
 * Sits inside the canvas so zoom and pan apply natively; markers counter-scale and
 * counter-rotate so they remain crisp and upright at every zoom level.
 * Supports both Touch Edit mode (across all canvas images) and global ⌘/Ctrl+Click.
 */
export function ImagePinCanvasLayer() {
  const editor = useEditor();
  const { t, i18n } = useTranslation("canvas");
  const pins = useComposerPins((state) => state.pins);
  const pinModeShapeId = useComposerPins((state) => state.pinModeShapeId);
  const editingPinId = useComposerPins((state) => state.editingPinId);
  const isTouchEditMode = pinModeShapeId !== null;
  const [modifierHeld, setModifierHeld] = useState(false);

  // Track ⌘ (Mac) / Ctrl (Win) key so hovering images shows a subtle Touch Edit cue.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey) setModifierHeld(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (!event.metaKey && !event.ctrlKey) setModifierHeld(false);
    };
    const onBlur = () => setModifierHeld(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // Global ⌘/Ctrl + Click anywhere on a canvas image drops a Touch Edit pin immediately.
  useEffect(() => {
    const container = editor.getContainer();
    const handleCapturePointerDown = (event: globalThis.PointerEvent) => {
      if (event.button !== 0 || !(event.metaKey || event.ctrlKey) || event.altKey) return;
      if (useComposerPins.getState().pinModeShapeId !== null) return;
      const target = event.target as HTMLElement | null;
      if (
        target?.closest("[data-image-pin-note], [data-image-pin-marker], [data-image-pin-mode-bar]")
      ) {
        return;
      }

      const page = screenToPage(
        { x: event.clientX, y: event.clientY },
        editor.getCamera(),
        editor.getViewportScreenBounds(),
      );
      const hitShape = editor.getShapeAtPoint(page, { hitInside: true });
      if (!hitShape || hitShape.type !== "image") return;
      const geometry = getShapePinGeometry(editor, hitShape.id);
      if (!geometry?.imageUrl) return;
      const point = localToImagePoint(pageToLocal(page, geometry.transform), geometry.layout);
      if (!point) return;

      event.preventDefault();
      event.stopPropagation();

      const agent = useAgentStore.getState();
      const projectId = useAIStore.getState().projectId;
      if (agent.chatComposerMode !== "agent") {
        agent.setChatComposerMode("agent", projectId ?? null);
      }
      if (!agent.isOpen) agent.openPanel();

      const insertNow = () => {
        const { commands, pins: draftPins } = useComposerPins.getState();
        if (!commands) return false;
        if (draftPins.length >= MAX_AGENT_MESSAGE_PINS) {
          toast.info(t("chat.pins.limit", { count: MAX_AGENT_MESSAGE_PINS }));
          return true;
        }
        const imageIds = new Set(
          draftPins.map((pin) => JSON.stringify([pin.shapeId, pin.imageUrl])),
        );
        imageIds.add(JSON.stringify([geometry.shape.id, geometry.imageUrl]));
        if (imageIds.size > MAX_AGENT_PINNED_IMAGES) {
          toast.info(t("chat.pins.imageLimit", { count: MAX_AGENT_PINNED_IMAGES }));
          return true;
        }
        const pinId = createComposerPinId();
        commands.insert({
          pinId,
          imageUrl: geometry.imageUrl!,
          shapeId: geometry.shape.id,
          imageLabel: geometry.label,
          x: point.x,
          y: point.y,
          note: "",
        });
        void recognizePinObject({
          pinId,
          imageUrl: geometry.imageUrl!,
          x: point.x,
          y: point.y,
          locale: i18n.resolvedLanguage,
        });
        return true;
      };

      if (!insertNow()) {
        // Wait a frame for the Agent composer to mount & register commands if the panel just opened.
        requestAnimationFrame(() => {
          if (!insertNow()) {
            setTimeout(() => {
              insertNow();
            }, 80);
          }
        });
      }
    };

    container.addEventListener("pointerdown", handleCapturePointerDown, true);
    return () => container.removeEventListener("pointerdown", handleCapturePointerDown, true);
  }, [editor, i18n.resolvedLanguage, t]);

  // Clicking outside an open pin popover dismisses it cleanly.
  useEffect(() => {
    if (!editingPinId) return;
    const handleOutside = (event: globalThis.PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          "[data-image-pin-note], [data-image-pin-marker], [data-radix-popper-content-wrapper], [data-composer-pin]",
        )
      ) {
        return;
      }
      useComposerPins.getState().setEditingPin(null);
    };
    window.addEventListener("pointerdown", handleOutside, true);
    return () => window.removeEventListener("pointerdown", handleOutside, true);
  }, [editingPinId]);

  const activeImageIds = useValue("touch edit image shape ids", () => {
    if (isTouchEditMode || modifierHeld) {
      return editor
        .getCurrentPageShapes()
        .filter((shape) => shape.type === "image")
        .map((shape) => shape.id);
    }
    return [...new Set(pins.map((pin) => pin.shapeId).filter(Boolean))];
  }, [editor, isTouchEditMode, modifierHeld, pins]);

  const geometries = useValue(
    "image pin geometries",
    () =>
      activeImageIds
        .map((shapeId) => getShapePinGeometry(editor, shapeId))
        .filter((geometry): geometry is ShapePinGeometry => geometry !== null),
    [editor, activeImageIds.join("|")],
  );
  const zoom = useValue("image pin zoom", () => editor.getZoomLevel(), [editor]);

  const pinModeShapeExists = useValue(
    "image pin mode shape",
    () =>
      !pinModeShapeId ||
      pinModeShapeId === "*" ||
      Boolean(editor.getShape(pinModeShapeId as TLShapeId)),
    [editor, pinModeShapeId],
  );
  useEffect(() => {
    if (!pinModeShapeExists) useComposerPins.getState().setPinMode(null);
  }, [pinModeShapeExists]);

  return (
    <>
      {geometries.map((geometry) => {
        const shapePins = pins.filter((pin) => pin.shapeId === geometry.shape.id);
        const interactive = isTouchEditMode && Boolean(geometry.imageUrl);
        if (!interactive && !modifierHeld && shapePins.length === 0) return null;
        return (
          <PinnedShape
            key={geometry.shape.id}
            geometry={geometry}
            zoom={zoom}
            active={interactive}
            modifierCue={!isTouchEditMode && modifierHeld && Boolean(geometry.imageUrl)}
            isFocusedShape={geometry.shape.id === pinModeShapeId}
            pins={shapePins}
          />
        );
      })}
    </>
  );
}

function PinnedShape({
  geometry,
  zoom,
  active,
  modifierCue,
  isFocusedShape,
  pins,
}: {
  geometry: ShapePinGeometry;
  zoom: number;
  active: boolean;
  modifierCue: boolean;
  isFocusedShape: boolean;
  pins: ComposerPinAttrs[];
}) {
  const editor = useEditor();
  const { t, i18n } = useTranslation("canvas");
  const toolMode = useComposerPins((state) => state.toolMode);
  const { shape, transform, layout } = geometry;

  const [hoveredSurface, setHoveredSurface] = useState(false);
  const [draftBox, setDraftBox] = useState<TouchEditArea | null>(null);
  const [draftLasso, setDraftLasso] = useState<number[]>([]);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const lassoRef = useRef<number[] | null>(null);

  const clientToNormalized = (clientX: number, clientY: number) => {
    const page = screenToPage(
      { x: clientX, y: clientY },
      editor.getCamera(),
      editor.getViewportScreenBounds(),
    );
    return localToImagePoint(pageToLocal(page, transform), layout);
  };

  const insertTouchPin = (input: {
    x: number;
    y: number;
    area?: TouchEditArea;
    lassoPoints?: number[];
    openEditor?: boolean;
  }) => {
    const { commands, pins: draftPins } = useComposerPins.getState();
    if (!commands) return;
    if (!geometry.imageUrl) {
      toast.error(t("chat.pins.imageNotReady"));
      return;
    }
    if (draftPins.length >= MAX_AGENT_MESSAGE_PINS) {
      toast.info(t("chat.pins.limit", { count: MAX_AGENT_MESSAGE_PINS }));
      return;
    }
    const imageIds = new Set(draftPins.map((pin) => JSON.stringify([pin.shapeId, pin.imageUrl])));
    imageIds.add(JSON.stringify([shape.id, geometry.imageUrl]));
    if (imageIds.size > MAX_AGENT_PINNED_IMAGES) {
      toast.info(t("chat.pins.imageLimit", { count: MAX_AGENT_PINNED_IMAGES }));
      return;
    }

    const pinId = createComposerPinId();
    commands.insert({
      pinId,
      imageUrl: geometry.imageUrl,
      shapeId: shape.id,
      imageLabel: geometry.label,
      x: input.x,
      y: input.y,
      ...(input.area ? { area: input.area } : {}),
      note: "",
    });
    if (input.lassoPoints && input.lassoPoints.length >= 6) {
      useComposerPins.getState().setLassoPoints(pinId, input.lassoPoints);
    }
    if (input.openEditor) {
      useComposerPins.getState().setEditingPin(pinId);
    }
    void recognizePinObject({
      pinId,
      imageUrl: geometry.imageUrl,
      x: input.x,
      y: input.y,
      area: input.area,
      locale: i18n.resolvedLanguage,
    });
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!active || event.button !== 0) return;
    event.preventDefault();
    stopEventPropagation(event);

    const point = clientToNormalized(event.clientX, event.clientY);
    if (!point) return;

    if (toolMode === "pin") {
      insertTouchPin({ x: point.x, y: point.y, openEditor: false });
      return;
    }

    if (toolMode === "box") {
      dragStartRef.current = point;
      setDraftBox({ x1: point.x, y1: point.y, x2: point.x, y2: point.y });
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }

    lassoRef.current = [point.x, point.y];
    setDraftLasso([point.x, point.y]);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!active) return;
    if (dragStartRef.current) {
      const point = clientToNormalized(event.clientX, event.clientY);
      if (!point) return;
      const start = dragStartRef.current;
      setDraftBox({
        x1: Math.min(start.x, point.x),
        y1: Math.min(start.y, point.y),
        x2: Math.max(start.x, point.x),
        y2: Math.max(start.y, point.y),
      });
      return;
    }
    if (lassoRef.current) {
      const point = clientToNormalized(event.clientX, event.clientY);
      if (!point) return;
      const pts = lassoRef.current;
      const prevX = pts[pts.length - 2];
      const prevY = pts[pts.length - 1];
      if (Math.hypot(point.x - prevX, point.y - prevY) < 0.008) return;
      pts.push(point.x, point.y);
      setDraftLasso([...pts]);
    }
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current) {
      const start = dragStartRef.current;
      dragStartRef.current = null;
      const end = clientToNormalized(event.clientX, event.clientY) ?? start;
      const area: TouchEditArea = {
        x1: Math.min(start.x, end.x),
        y1: Math.min(start.y, end.y),
        x2: Math.max(start.x, end.x),
        y2: Math.max(start.y, end.y),
      };
      setDraftBox(null);
      if (hasAreaBox(area)) {
        insertTouchPin({
          x: (area.x1 + area.x2) / 2,
          y: (area.y1 + area.y2) / 2,
          area,
          openEditor: true,
        });
      } else {
        insertTouchPin({ x: start.x, y: start.y, openEditor: false });
      }
      return;
    }

    if (lassoRef.current) {
      const pts = lassoRef.current;
      lassoRef.current = null;
      setDraftLasso([]);
      if (pts.length >= 6) {
        let minX = 1;
        let minY = 1;
        let maxX = 0;
        let maxY = 0;
        for (let i = 0; i < pts.length; i += 2) {
          minX = Math.min(minX, pts[i]);
          maxX = Math.max(maxX, pts[i]);
          minY = Math.min(minY, pts[i + 1]);
          maxY = Math.max(maxY, pts[i + 1]);
        }
        const area: TouchEditArea = {
          x1: clamp01(minX),
          y1: clamp01(minY),
          x2: clamp01(maxX),
          y2: clamp01(maxY),
        };
        insertTouchPin({
          x: (area.x1 + area.x2) / 2,
          y: (area.y1 + area.y2) / 2,
          area,
          lassoPoints: pts,
          openEditor: true,
        });
      }
    }
  };

  const showOutline =
    (active && (isFocusedShape || hoveredSurface)) || (modifierCue && hoveredSurface);
  const draftBoxTopLeft = draftBox
    ? imagePointToLocal({ x: draftBox.x1, y: draftBox.y1 }, layout)
    : null;
  const draftBoxBottomRight = draftBox
    ? imagePointToLocal({ x: draftBox.x2, y: draftBox.y2 }, layout)
    : null;

  return (
    <div
      data-image-pin-shape={shape.id}
      className={cn(
        "absolute top-0 left-0 rounded-xl transition-[outline-color] duration-150",
        active ? "pointer-events-auto" : "pointer-events-none",
      )}
      style={{
        width: layout.size.w,
        height: layout.size.h,
        transformOrigin: "0 0",
        transform: `translate(${transform.x}px, ${transform.y}px) rotate(${transform.rotation}rad)`,
        zIndex: 100_000,
        cursor: active ? "crosshair" : undefined,
        outline: showOutline
          ? `${2 / zoom}px dashed hsl(var(--primary) / ${hoveredSurface || isFocusedShape ? "0.9" : "0.45"})`
          : undefined,
        outlineOffset: showOutline ? 4 / zoom : undefined,
      }}
      onPointerEnter={() => setHoveredSurface(true)}
      onPointerLeave={() => setHoveredSurface(false)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        dragStartRef.current = null;
        lassoRef.current = null;
        setDraftBox(null);
        setDraftLasso([]);
      }}
    >
      {/* Live box selection draft */}
      {draftBoxTopLeft && draftBoxBottomRight ? (
        <div
          className="pointer-events-none absolute bg-primary/8"
          style={{
            left: Math.min(draftBoxTopLeft.x, draftBoxBottomRight.x),
            top: Math.min(draftBoxTopLeft.y, draftBoxBottomRight.y),
            width: Math.abs(draftBoxBottomRight.x - draftBoxTopLeft.x),
            height: Math.abs(draftBoxBottomRight.y - draftBoxTopLeft.y),
            border: `${2 / zoom}px dashed hsl(var(--primary))`,
          }}
        />
      ) : null}

      {/* Live lasso draft */}
      {draftLasso.length >= 4 ? (
        <LassoPathSvg points={draftLasso} layout={layout} zoom={zoom} closed={false} />
      ) : null}

      {/* Rendered pins / boxes / lassos */}
      {pins.map((pin) => (
        <PinOverlayItem
          key={pin.pinId}
          pin={pin}
          geometry={geometry}
          zoom={zoom}
          counterTransform={`rotate(${-transform.rotation}rad) scale(${1 / zoom})`}
        />
      ))}
    </div>
  );
}

function LassoPathSvg({
  points,
  layout,
  zoom,
  closed,
}: {
  points: number[];
  layout: ShapePinGeometry["layout"];
  zoom: number;
  closed: boolean;
}) {
  const localCoords: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < points.length; i += 2) {
    const pt = imagePointToLocal({ x: points[i], y: points[i + 1] }, layout);
    localCoords.push({ x: pt.x, y: pt.y });
  }
  if (localCoords.length < 2) return null;
  let d = `M ${localCoords[0].x} ${localCoords[0].y}`;
  for (let i = 1; i < localCoords.length; i += 1) {
    d += ` L ${localCoords[i].x} ${localCoords[i].y}`;
  }
  if (closed) d += " Z";

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-visible"
      width={layout.size.w}
      height={layout.size.h}
    >
      <path
        d={d}
        fill={closed ? "hsl(var(--primary) / 0.08)" : "none"}
        stroke="hsl(var(--primary))"
        strokeWidth={2 / zoom}
        strokeDasharray={closed ? `${6 / zoom} ${4 / zoom}` : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PinOverlayItem({
  pin,
  geometry,
  zoom,
  counterTransform,
}: {
  pin: ComposerPinAttrs;
  geometry: ShapePinGeometry;
  zoom: number;
  counterTransform: string;
}) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const editing = useComposerPins((state) => state.editingPinId === pin.pinId);
  const hovered = useComposerPins((state) => state.hoveredPinId === pin.pinId);
  const detecting = useComposerPins((state) => Boolean(state.detectingByPinId[pin.pinId]));
  const lassoPoints = useComposerPins((state) => state.lassoByPinId[pin.pinId]);
  const [dragging, setDragging] = useState(false);

  const { layout, transform } = geometry;
  const area = hasAreaBox(pin.area) ? pin.area : null;
  const hasBox = area !== null;

  // Anchor the teardrop pin at bottom-right of area box (Lovart convention) or exact point.
  const anchorNormalized = area ? { x: area.x2, y: area.y2 } : { x: pin.x, y: pin.y };
  const local = imagePointToLocal(anchorNormalized, layout);
  if (!local.visible) return null;

  const boxTL = area ? imagePointToLocal({ x: area.x1, y: area.y1 }, layout) : null;
  const boxBR = area ? imagePointToLocal({ x: area.x2, y: area.y2 }, layout) : null;

  const handlePinPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    stopEventPropagation(event);

    const startClientX = event.clientX;
    const startClientY = event.clientY;
    let moved = false;

    const handleMove = (moveEvent: globalThis.PointerEvent) => {
      if (
        !moved &&
        Math.hypot(moveEvent.clientX - startClientX, moveEvent.clientY - startClientY) < 4
      ) {
        return;
      }
      moved = true;
      setDragging(true);
      const page = screenToPage(
        { x: moveEvent.clientX, y: moveEvent.clientY },
        editor.getCamera(),
        editor.getViewportScreenBounds(),
      );
      const nextPt = localToImagePoint(pageToLocal(page, transform), layout);
      if (!nextPt) return;
      if (hasBox && pin.area) {
        const dx = nextPt.x - pin.area.x2;
        const dy = nextPt.y - pin.area.y2;
        const w = pin.area.x2 - pin.area.x1;
        const h = pin.area.y2 - pin.area.y1;
        const x1 = clamp01(Math.min(1 - w, pin.area.x1 + dx));
        const y1 = clamp01(Math.min(1 - h, pin.area.y1 + dy));
        useComposerPins.getState().commands?.update(pin.pinId, {
          x: x1 + w / 2,
          y: y1 + h / 2,
          area: { x1, y1, x2: x1 + w, y2: y1 + h },
        });
      } else {
        useComposerPins.getState().commands?.update(pin.pinId, {
          x: nextPt.x,
          y: nextPt.y,
        });
      }
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      setDragging(false);
      if (!moved) {
        useComposerPins.getState().setEditingPin(editing ? null : pin.pinId);
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const handleBoxCornerResize = (corner: "tl" | "br", event: PointerEvent<HTMLButtonElement>) => {
    if (!hasBox || !pin.area || event.button !== 0) return;
    event.preventDefault();
    stopEventPropagation(event);

    const startArea = pin.area;
    const handleMove = (moveEvent: globalThis.PointerEvent) => {
      const page = screenToPage(
        { x: moveEvent.clientX, y: moveEvent.clientY },
        editor.getCamera(),
        editor.getViewportScreenBounds(),
      );
      const pt = localToImagePoint(pageToLocal(page, transform), layout);
      if (!pt) return;
      const nextArea: TouchEditArea =
        corner === "tl"
          ? {
              x1: Math.min(pt.x, startArea.x2 - 0.02),
              y1: Math.min(pt.y, startArea.y2 - 0.02),
              x2: startArea.x2,
              y2: startArea.y2,
            }
          : {
              x1: startArea.x1,
              y1: startArea.y1,
              x2: Math.max(pt.x, startArea.x1 + 0.02),
              y2: Math.max(pt.y, startArea.y1 + 0.02),
            };
      useComposerPins.getState().commands?.update(pin.pinId, {
        x: (nextArea.x1 + nextArea.x2) / 2,
        y: (nextArea.y1 + nextArea.y2) / 2,
        area: nextArea,
      });
    };
    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const objectLabel = pin.objectLabel?.trim() ?? "";
  const note = pin.note.trim();
  const showAddDescriptionPill = !editing && !dragging && !note;
  const showHoverPreview = !editing && !dragging && hovered && Boolean(note);

  return (
    <>
      {lassoPoints && lassoPoints.length >= 6 ? (
        <LassoPathSvg points={lassoPoints} layout={layout} zoom={zoom} closed />
      ) : hasBox && boxTL && boxBR ? (
        <>
          <div
            className="pointer-events-none absolute bg-primary/6"
            style={{
              left: Math.min(boxTL.x, boxBR.x),
              top: Math.min(boxTL.y, boxBR.y),
              width: Math.abs(boxBR.x - boxTL.x),
              height: Math.abs(boxBR.y - boxTL.y),
              border: `${2 / zoom}px dashed hsl(var(--primary))`,
            }}
          />
          <button
            type="button"
            aria-label={t("chat.pins.resizeArea")}
            onPointerDown={(event) => handleBoxCornerResize("tl", event)}
            className="pointer-events-auto absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize rounded-full border-2 border-background bg-primary shadow-sm"
            style={{
              left: Math.min(boxTL.x, boxBR.x),
              top: Math.min(boxTL.y, boxBR.y),
              transform: `translate(-50%, -50%) scale(${1 / zoom})`,
            }}
          />
          <button
            type="button"
            aria-label={t("chat.pins.resizeArea")}
            onPointerDown={(event) => handleBoxCornerResize("br", event)}
            className="pointer-events-auto absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize rounded-full border-2 border-background bg-primary shadow-sm"
            style={{
              left: Math.max(boxTL.x, boxBR.x),
              top: Math.max(boxTL.y, boxBR.y),
              transform: `translate(-50%, -50%) scale(${1 / zoom})`,
            }}
          />
        </>
      ) : null}

      <div
        className="pointer-events-none absolute"
        style={{
          left: local.x + (hasBox ? 8 / zoom : 0),
          top: local.y,
          transform: counterTransform,
          transformOrigin: "0 0",
          zIndex: editing ? 50 : hovered ? 40 : 30,
        }}
      >
        {/* Expanding sonar ripple on drop */}
        <span
          aria-hidden="true"
          className="touch-pin-ripple pointer-events-none absolute top-0 left-0 h-6 w-6 rounded-full border-2 border-primary/80"
        />

        {/* Teardrop numbered pin anchored so bottom-left tail points directly at (0, 0) */}
        <button
          type="button"
          data-image-pin-marker={pin.number}
          aria-label={t("chat.pins.edit", { number: pin.number })}
          onPointerDown={handlePinPointerDown}
          onMouseEnter={() => useComposerPins.getState().setHoveredPin(pin.pinId)}
          onMouseLeave={() => {
            if (useComposerPins.getState().hoveredPinId === pin.pinId) {
              useComposerPins.getState().setHoveredPin(null);
            }
          }}
          className={cn(
            "touch-pin-drop pointer-events-auto absolute -top-[32px] left-0 inline-flex h-[32px] w-[32px] select-none items-center justify-center rounded-tl-[16px] rounded-tr-[16px] rounded-br-[16px] rounded-bl-[3px] border-2 border-background font-semibold text-[13px] tabular-nums leading-none transition-transform duration-150",
            dragging ? "cursor-grabbing scale-110" : "cursor-pointer hover:scale-108",
            editing || hovered
              ? "bg-foreground text-background shadow-[0_0_0_2.5px_hsl(var(--primary)),0_10px_24px_rgba(0,0,0,0.45)]"
              : "bg-primary text-primary-foreground shadow-[0_8px_20px_rgba(0,0,0,0.38)]",
          )}
        >
          {detecting ? (
            <span
              aria-hidden="true"
              className="touch-pin-detect-ring pointer-events-none absolute -inset-1 rounded-tl-[18px] rounded-tr-[18px] rounded-br-[18px] rounded-bl-[4px] border border-primary/70"
            />
          ) : null}
          {pin.number}
        </button>

        {/* Idle "Add description" pill right beside the pin (Lovart signature UX) */}
        {showAddDescriptionPill ? (
          <button
            type="button"
            data-image-pin-add-desc={pin.number}
            onPointerDown={(event) => {
              event.preventDefault();
              stopEventPropagation(event);
            }}
            onPointerUp={stopEventPropagation}
            onClick={(event) => {
              event.stopPropagation();
              useComposerPins.getState().setEditingPin(pin.pinId);
            }}
            className="touch-pin-popover-in pointer-events-auto absolute -top-[30px] left-[40px] flex h-[28px] max-w-[200px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-border/80 bg-popover/90 px-3 text-xs font-medium text-foreground shadow-[0_8px_24px_rgba(0,0,0,0.36)] backdrop-blur-md transition-colors hover:bg-popover"
          >
            {objectLabel ? (
              <>
                <span className="max-w-[90px] truncate text-foreground">{objectLabel}</span>
                <span className="text-muted-foreground">·</span>
                <span className="text-muted-foreground">{t("chat.pins.addDescription")}</span>
              </>
            ) : (
              <span className="text-muted-foreground">{t("chat.pins.addDescription")}</span>
            )}
          </button>
        ) : null}

        {/* Smooth hover preview when collapsed & already has a description */}
        {showHoverPreview ? (
          <div className="touch-pin-popover-in pointer-events-none absolute -top-[32px] left-[40px] max-w-[240px] rounded-xl border border-border/80 bg-popover/95 px-2.5 py-1.5 text-xs text-foreground shadow-[0_12px_28px_rgba(0,0,0,0.42)] backdrop-blur-md">
            {objectLabel ? (
              <div className="mb-0.5 text-[11px] font-medium text-muted-foreground">
                {objectLabel}
              </div>
            ) : null}
            <p className="line-clamp-2 leading-4">{note}</p>
          </div>
        ) : null}

        {/* Expanded inline Touch Edit compose popover */}
        {editing ? <ImagePinPopover pin={pin} /> : null}
      </div>
    </>
  );
}
