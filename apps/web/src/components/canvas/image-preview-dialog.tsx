import { ArrowsOutSimpleIcon, MinusIcon, PlusIcon, XIcon } from "@phosphor-icons/react";
import { type PointerEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEditor } from "tldraw";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  clampPreviewView,
  getPreviewFitScale,
  MAX_PREVIEW_SCALE,
  type PreviewSize,
  type PreviewView,
  zoomPreviewAt,
} from "./image-preview-geometry";

type ImagePreviewDialogProps = { src: string; alt: string; onClose: () => void };

export function ImagePreviewDialog(props: ImagePreviewDialogProps) {
  const editor = useEditor();
  const menuId = `berryon-image-preview-${useId()}`;
  const openerRef = useRef(
    typeof document !== "undefined" && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  useLayoutEffect(() => {
    // Native tldraw shortcuts run before React's portal event handlers.
    editor.menus.addOpenMenu(menuId);
    return () => {
      editor.menus.deleteOpenMenu(menuId);
    };
  }, [editor, menuId]);
  return <OriginalImagePreview key={props.src} {...props} returnFocusTo={openerRef.current} />;
}

function OriginalImagePreview({
  src,
  alt,
  onClose,
  returnFocusTo,
}: ImagePreviewDialogProps & { returnFocusTo: HTMLElement | null }) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const contentRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLElement>(null);
  const fitRef = useRef(true);
  const dragRef = useRef<{ pointerId: number; x: number; y: number; view: PreviewView } | null>(
    null,
  );
  const [image, setImage] = useState<PreviewSize | null>(null);
  const [viewport, setViewport] = useState<PreviewSize>({ width: 0, height: 0 });
  const [view, setView] = useState<PreviewView>({ scale: 1, x: 0, y: 0 });
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [dragging, setDragging] = useState(false);
  const ready = image !== null && viewport.width > 0 && viewport.height > 0;
  const fitScale = image ? getPreviewFitScale(image, viewport) : 1;

  useLayoutEffect(() => {
    if (!image) return;
    const element = viewportRef.current;
    if (!element) return;
    const measure = () => setViewport({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [image]);

  useLayoutEffect(() => {
    if (!image || viewport.width <= 0 || viewport.height <= 0) return;
    setView((current) =>
      fitRef.current
        ? { scale: getPreviewFitScale(image, viewport), x: 0, y: 0 }
        : clampPreviewView(current, image, viewport),
    );
  }, [image, viewport]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", handleEscape, { capture: true });
    return () => window.removeEventListener("keydown", handleEscape, { capture: true });
  }, [onClose]);

  useEffect(() => {
    const element = viewportRef.current;
    const content = contentRef.current;
    if (!element || !content) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (!image || !ready || event.deltaY === 0 || !element.contains(event.target as Node)) return;
      const bounds = element.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : 1;
      const delta = event.deltaMode === 2 ? event.deltaY * viewport.height : event.deltaY * unit;
      fitRef.current = false;
      dragRef.current = null;
      setDragging(false);
      setView((current) =>
        zoomPreviewAt(
          current,
          current.scale * Math.exp(-Math.max(-100, Math.min(100, delta)) * 0.01),
          {
            x: event.clientX - bounds.left - viewport.width / 2,
            y: event.clientY - bounds.top - viewport.height / 2,
          },
          image,
          viewport,
        ),
      );
    };
    content.addEventListener("wheel", handleWheel, { passive: false });
    return () => content.removeEventListener("wheel", handleWheel);
  }, [image, ready, viewport]);

  const zoom = (scale: number) => {
    if (!image || !ready) return;
    fitRef.current = false;
    setView((current) => zoomPreviewAt(current, scale, { x: 0, y: 0 }, image, viewport));
  };

  const fit = () => {
    fitRef.current = true;
    setView({ scale: fitScale, x: 0, y: 0 });
  };

  const endDrag = (event: PointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        ref={contentRef}
        hideCloseButton
        srTitle={t("imagePreview.open")}
        srDescription={t("imagePreview.description")}
        style={{ zIndex: 500 }}
        className="dark left-0 top-0 flex h-dvh w-dvw max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden overscroll-contain rounded-none border-0 bg-background p-0 text-foreground sm:max-w-none sm:rounded-none"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (returnFocusTo?.isConnected) returnFocusTo.focus();
          else editor.getContainer().focus();
        }}
        onKeyDown={(event) => event.stopPropagation()}
        onKeyUp={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        onPointerMove={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          onClose();
        }}
      >
        <div className="z-10 flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2">
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("imagePreview.zoomOut")}
              title={t("imagePreview.zoomOut")}
              disabled={!ready || view.scale <= fitScale}
              onClick={() => zoom(view.scale / 1.25)}
            >
              <MinusIcon />
            </Button>
            <span className="min-w-14 text-center text-sm tabular-nums">
              {ready ? `${Math.round(view.scale * 100)}%` : "—"}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("imagePreview.zoomIn")}
              title={t("imagePreview.zoomIn")}
              disabled={!ready || view.scale >= MAX_PREVIEW_SCALE}
              onClick={() => zoom(view.scale * 1.25)}
            >
              <PlusIcon />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={!ready}
              onClick={fit}
              title={t("imagePreview.fit")}
            >
              <ArrowsOutSimpleIcon />
              {t("imagePreview.fit")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={!ready}
              onClick={() => zoom(1)}
              title={t("imagePreview.actualSizeDescription")}
            >
              {t("imagePreview.actualSize")}
            </Button>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("imagePreview.close")}
            title={t("imagePreview.close")}
            onClick={onClose}
          >
            <XIcon />
          </Button>
        </div>
        <div className="min-h-0 flex-1 p-4 sm:p-6">
          <section
            ref={viewportRef}
            // biome-ignore lint/a11y/noNoninteractiveTabindex: image viewport accepts arrow-key panning
            tabIndex={0}
            aria-label={t("imagePreview.open")}
            aria-description={t("imagePreview.description")}
            className="relative h-full w-full touch-none select-none overflow-hidden overscroll-contain focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            style={{ cursor: dragging ? "grabbing" : "grab" }}
            onKeyDown={(event) => {
              const offsets: Record<string, { x: number; y: number }> = {
                ArrowLeft: { x: 80, y: 0 },
                ArrowRight: { x: -80, y: 0 },
                ArrowUp: { x: 0, y: 80 },
                ArrowDown: { x: 0, y: -80 },
              };
              const offset = offsets[event.key];
              if (!offset || !image || !ready) return;
              event.preventDefault();
              event.stopPropagation();
              fitRef.current = false;
              setView((current) =>
                clampPreviewView(
                  { ...current, x: current.x + offset.x, y: current.y + offset.y },
                  image,
                  viewport,
                ),
              );
            }}
            onPointerDown={(event) => {
              if (!ready || event.button !== 0 || !event.isPrimary) return;
              event.preventDefault();
              event.currentTarget.focus();
              fitRef.current = false;
              dragRef.current = {
                pointerId: event.pointerId,
                x: event.clientX,
                y: event.clientY,
                view,
              };
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragging(true);
            }}
            onPointerMove={(event) => {
              const drag = dragRef.current;
              if (!drag || drag.pointerId !== event.pointerId || !image) return;
              setView(
                clampPreviewView(
                  {
                    ...drag.view,
                    x: drag.view.x + event.clientX - drag.x,
                    y: drag.view.y + event.clientY - drag.y,
                  },
                  image,
                  viewport,
                ),
              );
            }}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={() => {
              dragRef.current = null;
              setDragging(false);
            }}
          >
            {!failed ? (
              <CdnImage
                key={attempt}
                src={src}
                alt={alt}
                draggable={false}
                onLoad={(event) => {
                  const { naturalWidth, naturalHeight } = event.currentTarget;
                  if (!naturalWidth || !naturalHeight) {
                    setFailed(true);
                    return;
                  }
                  fitRef.current = true;
                  setImage({ width: naturalWidth, height: naturalHeight });
                }}
                onError={() => {
                  setImage(null);
                  setFailed(true);
                }}
                className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
                style={{
                  width: image?.width,
                  height: image?.height,
                  visibility: ready ? "visible" : "hidden",
                  transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
                }}
              />
            ) : null}
            {!ready || failed ? (
              <div
                className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground"
                role="status"
              >
                {failed ? t("imagePreview.loadFailed") : t("imagePreview.loading")}
                {failed ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setFailed(false);
                      setAttempt((current) => current + 1);
                    }}
                  >
                    {t("imagePreview.retry")}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
