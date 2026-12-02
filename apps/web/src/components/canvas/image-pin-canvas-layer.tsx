import { CheckIcon, TrashIcon } from "@phosphor-icons/react";
import { MAX_AGENT_MESSAGE_PINS, MAX_AGENT_PINNED_IMAGES } from "@repo/shared";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor, useValue } from "tldraw";
import {
  imagePointToLocal,
  localToImagePoint,
  pageToLocal,
  screenToPage,
} from "@/lib/image-pin-geometry";
import { isComposingKey } from "@/lib/ime-keyboard";
import { cn } from "@/lib/utils";
import {
  type ComposerPinAttrs,
  createComposerPinId,
  useComposerPins,
} from "@/stores/use-composer-pins";
import { getShapePinGeometry, type ShapePinGeometry } from "./image-pin-shape";

/**
 * Page-space layer for image pins. It sits inside the canvas so zoom and pan apply natively;
 * markers are counter-scaled and counter-rotated so they stay upright at a constant size.
 * Markers are display-only overlays and never become part of the artwork.
 */
export function ImagePinCanvasLayer() {
  const editor = useEditor();
  const pins = useComposerPins((state) => state.pins);
  const pinModeShapeId = useComposerPins((state) => state.pinModeShapeId);
  const shapeIds = [
    ...new Set([...pins.map((pin) => pin.shapeId), pinModeShapeId].filter(Boolean)),
  ] as string[];
  const geometries = useValue(
    "image pin geometries",
    () =>
      shapeIds
        .map((shapeId) => getShapePinGeometry(editor, shapeId))
        .filter((geometry): geometry is ShapePinGeometry => geometry !== null),
    [editor, shapeIds.join("|")],
  );
  const zoom = useValue("image pin zoom", () => editor.getZoomLevel(), [editor]);

  const pinModeShapeExists = useValue(
    "image pin mode shape",
    () => !pinModeShapeId || Boolean(editor.getShape(pinModeShapeId as TLShapeId)),
    [editor, pinModeShapeId],
  );
  useEffect(() => {
    if (!pinModeShapeExists) useComposerPins.getState().setPinMode(null);
  }, [pinModeShapeExists]);

  return (
    <>
      {geometries.map((geometry) => (
        <PinnedShape
          key={geometry.shape.id}
          geometry={geometry}
          zoom={zoom}
          active={geometry.shape.id === pinModeShapeId}
          pins={pins.filter((pin) => pin.shapeId === geometry.shape.id)}
        />
      ))}
    </>
  );
}

function PinnedShape({
  geometry,
  zoom,
  active,
  pins,
}: {
  geometry: ShapePinGeometry;
  zoom: number;
  active: boolean;
  pins: ComposerPinAttrs[];
}) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const { shape, transform, layout } = geometry;

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!active || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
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
    const page = screenToPage(
      { x: event.clientX, y: event.clientY },
      editor.getCamera(),
      editor.getViewportScreenBounds(),
    );
    const point = localToImagePoint(pageToLocal(page, transform), layout);
    if (!point) return;
    const pinId = createComposerPinId();
    commands.insert({
      pinId,
      imageUrl: geometry.imageUrl,
      shapeId: shape.id,
      imageLabel: geometry.label,
      x: point.x,
      y: point.y,
      note: "",
    });
    useComposerPins.getState().setEditingPin(pinId);
  };

  return (
    <div
      data-image-pin-shape={shape.id}
      className={cn(
        "absolute top-0 left-0",
        active ? "pointer-events-auto" : "pointer-events-none",
      )}
      style={{
        width: layout.size.w,
        height: layout.size.h,
        transformOrigin: "0 0",
        transform: `translate(${transform.x}px, ${transform.y}px) rotate(${transform.rotation}rad)`,
        zIndex: 100_000,
        cursor: active ? "crosshair" : undefined,
        outline: active ? `${2 / zoom}px dashed hsl(var(--primary))` : undefined,
        outlineOffset: active ? 4 / zoom : undefined,
      }}
      onPointerDown={handlePointerDown}
    >
      {pins.map((pin) => {
        const local = imagePointToLocal(pin, layout);
        if (!local.visible) return null;
        return (
          <PinMarker
            key={pin.pinId}
            pin={pin}
            left={local.x}
            top={local.y}
            counterTransform={`rotate(${-transform.rotation}rad) scale(${1 / zoom})`}
          />
        );
      })}
    </div>
  );
}

function PinMarker({
  pin,
  left,
  top,
  counterTransform,
}: {
  pin: ComposerPinAttrs;
  left: number;
  top: number;
  counterTransform: string;
}) {
  const { t } = useTranslation("canvas");
  const editing = useComposerPins((state) => state.editingPinId === pin.pinId);
  return (
    <div
      className="pointer-events-none absolute"
      style={{ left, top, transform: counterTransform, transformOrigin: "0 0" }}
    >
      <button
        type="button"
        data-image-pin-marker={pin.number}
        aria-label={t("chat.pins.edit", { number: pin.number })}
        className="group pointer-events-auto absolute -top-[9px] -left-[9px] block h-[18px] w-[18px] cursor-pointer"
        onPointerDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
          useComposerPins.getState().setEditingPin(editing ? null : pin.pinId);
        }}
      >
        <span className="absolute inset-0 rounded-full border-2 border-primary shadow-[0_0_0_1.5px_hsl(var(--background)/0.9),0_2px_8px_rgba(0,0,0,0.45)]" />
        <span className="absolute top-1/2 left-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary" />
        <span
          className={cn(
            "absolute bottom-[13px] left-[13px] grid h-5 min-w-5 place-items-center rounded-full px-1 font-semibold text-[11px] tabular-nums leading-none shadow-[0_2px_8px_rgba(0,0,0,0.4)] ring-[1.5px] ring-background/90",
            editing ? "bg-foreground text-background" : "bg-primary text-primary-foreground",
          )}
        >
          {pin.number}
        </span>
      </button>
      {editing ? <PinNoteEditor pin={pin} /> : null}
    </div>
  );
}

function PinNoteEditor({ pin }: { pin: ComposerPinAttrs }) {
  const { t } = useTranslation("canvas");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const close = () => useComposerPins.getState().setEditingPin(null);
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (isComposingKey(event.nativeEvent)) return;
    if (event.key === "Enter" || event.key === "Escape") {
      event.preventDefault();
      close();
    }
  };

  return (
    <div
      data-image-pin-note={pin.number}
      className="pointer-events-auto absolute top-[16px] left-[16px] flex w-[248px] items-center gap-1 rounded-xl border border-border/80 bg-popover/95 p-1 pl-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur-sm"
      style={{ overscrollBehavior: "contain" }}
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <input
        ref={inputRef}
        value={pin.note}
        maxLength={500}
        placeholder={t("chat.pins.notePlaceholder")}
        aria-label={t("chat.pins.noteLabel", { number: pin.number })}
        className="h-7 min-w-0 flex-1 bg-transparent text-foreground text-sm outline-hidden placeholder:text-muted-foreground"
        onChange={(event) =>
          useComposerPins.getState().commands?.update(pin.pinId, { note: event.target.value })
        }
        onKeyDown={handleKeyDown}
      />
      <button
        type="button"
        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
        aria-label={t("chat.pins.remove", { number: pin.number })}
        onClick={() => useComposerPins.getState().commands?.remove(pin.pinId)}
      >
        <TrashIcon className="h-4 w-4" />
      </button>
      <button
        type="button"
        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
        aria-label={t("chat.pins.done")}
        onClick={close}
      >
        <CheckIcon className="h-4 w-4" weight="bold" />
      </button>
    </div>
  );
}
