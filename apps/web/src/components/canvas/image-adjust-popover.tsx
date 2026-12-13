import { XIcon } from "@phosphor-icons/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type TLShapeId, useEditor, useValue } from "tldraw";
import { requestCanvasSave } from "@/lib/canvas-events";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  type ImageAdjustments,
  parseImageAdjustments,
} from "@/lib/image-adjustments";
import { isComposingKey } from "@/lib/ime-keyboard";
import { hasOpenRadixOverlay } from "@/lib/overlay-keyboard";
import { computeSideCardPosition } from "./floating-action-bar-utils";
import { useDockSafeViewport } from "./floating-toolbar";

const CARD_WIDTH = 264;

const SLIDERS: { key: keyof ImageAdjustments; min: number; max: number }[] = [
  { key: "brightness", min: 50, max: 150 },
  { key: "contrast", min: 50, max: 150 },
  { key: "saturation", min: 50, max: 150 },
  { key: "temperature", min: -50, max: 50 },
  { key: "blur", min: 0, max: 20 },
];

interface ImageAdjustPopoverProps {
  shapeId: TLShapeId;
  onClose: () => void;
}

/**
 * Non-destructive Adjust: five sliders write `meta.adjustments`, which the canvas renders as a CSS
 * filter and the exporter bakes into the file. The source asset is never modified.
 */
export function ImageAdjustPopover({ shapeId, onClose }: ImageAdjustPopoverProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const viewport = useDockSafeViewport(editor);
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardHeight, setCardHeight] = useState(340);
  const [values, setValues] = useState<ImageAdjustments>(() =>
    parseImageAdjustments(editor.getShape(shapeId)?.meta.adjustments),
  );

  const imageRect = useValue("adjust popover image rect", () => {
    const bounds = editor.getShapePageBounds(shapeId);
    if (!bounds) return null;
    const topLeft = editor.pageToScreen({ x: bounds.x, y: bounds.y });
    const bottomRight = editor.pageToScreen({ x: bounds.maxX, y: bounds.maxY });
    return { left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y };
  }, [editor, shapeId]);

  useLayoutEffect(() => {
    const element = cardRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setCardHeight(element.offsetHeight));
    observer.observe(element);
    setCardHeight(element.offsetHeight);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        isComposingKey(event) ||
        event.key !== "Escape" ||
        hasOpenRadixOverlay()
      ) {
        return;
      }
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [onClose]);

  const apply = (next: ImageAdjustments) => {
    setValues(next);
    const shape = editor.getShape(shapeId);
    if (shape?.type !== "image") return;
    editor.updateShape({
      id: shape.id,
      type: "image",
      meta: sanitizeSerializableMeta({ ...shape.meta, adjustments: next }),
    });
  };

  const commit = () => requestCanvasSave();

  if (!imageRect) return null;
  const position = computeSideCardPosition(
    imageRect,
    { width: CARD_WIDTH, height: cardHeight },
    viewport,
  );

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-label={t("imageTools.adjust.title")}
      data-image-adjust-popover
      data-canvas-shortcuts="off"
      className="pointer-events-auto fixed z-50 flex flex-col gap-3 rounded-2xl border border-white/10 bg-neutral-900/95 p-4 text-neutral-50 shadow-2xl backdrop-blur-md"
      style={{ left: position.left, top: position.top, width: CARD_WIDTH }}
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{t("imageTools.adjust.title")}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("imageTools.adjust.close")}
          className="flex h-6 w-6 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-white/10 hover:text-neutral-50"
        >
          <XIcon className="h-3.5 w-3.5" />
        </button>
      </div>
      {SLIDERS.map(({ key, min, max }) => {
        const label = t(`imageTools.adjust.${key}`);
        return (
          <label key={key} className="flex flex-col gap-1.5 text-xs">
            <span className="flex items-center justify-between text-neutral-300">
              <span>{label}</span>
              <span className="tabular-nums text-neutral-50">{values[key]}</span>
            </span>
            <input
              type="range"
              min={min}
              max={max}
              step={1}
              value={values[key]}
              aria-label={label}
              className="h-1 w-full cursor-pointer accent-primary"
              onPointerDown={() => editor.markHistoryStoppingPoint(`adjust ${key}`)}
              onChange={(event) => apply({ ...values, [key]: Number(event.target.value) })}
              onPointerUp={commit}
              onKeyUp={commit}
            />
          </label>
        );
      })}
      <button
        type="button"
        onClick={() => {
          editor.markHistoryStoppingPoint("reset adjustments");
          apply({ ...DEFAULT_IMAGE_ADJUSTMENTS });
          commit();
        }}
        className="self-end rounded-full px-3 py-1 text-xs font-medium text-neutral-300 transition-colors hover:bg-white/10 hover:text-neutral-50"
      >
        {t("imageTools.adjust.reset")}
      </button>
    </div>
  );
}
