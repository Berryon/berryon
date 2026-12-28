import { ArrowsOutSimpleIcon, MinusIcon, PlusIcon } from "@phosphor-icons/react";
import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import {
  clampPreviewView,
  getPreviewFitScale,
  MAX_PREVIEW_SCALE,
  type PreviewSize,
  type PreviewView,
  zoomPreviewAt,
} from "./image-preview-geometry";
import { MediaPreviewShell, type PreviewEditor } from "./media-preview-shell";

export type ImagePreviewViewProps = {
  src: string;
  alt: string;
  onClose: () => void;
  returnFocusTo?: HTMLElement | null;
  /** Present on the tldraw canvas; omit for hosts outside it (the node canvas). */
  editor?: PreviewEditor;
  /** Extra header actions rendered after the zoom controls. */
  actions?: ReactNode;
  downloadable?: boolean;
};

/** tldraw-free zoomable viewer; `ImagePreviewDialog` is its design-canvas wrapper. */
export function ImagePreviewView(props: ImagePreviewViewProps) {
  return <OriginalImagePreview key={props.src} {...props} />;
}

function OriginalImagePreview({
  src,
  alt,
  onClose,
  returnFocusTo,
  editor,
  actions,
  downloadable,
}: ImagePreviewViewProps) {
  const { t } = useTranslation("canvas");
  const viewportRef = useRef<HTMLElement>(null);
  const fitRef = useRef(true);
  const moved = useRef(false);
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
    const element = viewportRef.current;
    if (!element) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (!image || !ready || event.deltaY === 0) return;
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
    element.addEventListener("wheel", handleWheel, { passive: false });
    return () => element.removeEventListener("wheel", handleWheel);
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
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  };

  return (
    <MediaPreviewShell
      editor={editor}
      downloadable={downloadable}
      label={alt}
      src={src}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      focusRef={viewportRef}
      toolbar={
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
          {actions}
        </div>
      }
    >
      <div className="min-h-0 flex-1 p-4 sm:p-6">
        <section
          ref={viewportRef}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: image viewport accepts arrow-key panning
          tabIndex={0}
          aria-label={t("imagePreview.open")}
          aria-description={t("imagePreview.description")}
          className="relative h-full w-full touch-none select-none overflow-hidden overscroll-contain focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          style={{ cursor: dragging ? "grabbing" : "grab" }}
          onDoubleClick={(event) => {
            if (
              !ready ||
              moved.current ||
              (event.target instanceof Element && event.target.closest("button"))
            )
              return;
            event.preventDefault();
            if (Math.abs(view.scale - fitScale) < 0.001) zoom(1);
            else fit();
          }}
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
            if (
              !ready ||
              event.button !== 0 ||
              !event.isPrimary ||
              (event.target instanceof Element && event.target.closest("button"))
            )
              return;
            event.preventDefault();
            event.currentTarget.focus();
            moved.current = false;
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
            if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) <= 3) return;
            moved.current = true;
            fitRef.current = false;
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
          {!failed && (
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
          )}
          {(!ready || failed) && (
            <div
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground"
              role="status"
            >
              {failed ? t("imagePreview.loadFailed") : t("imagePreview.loading")}
              {failed && (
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
              )}
            </div>
          )}
        </section>
      </div>
    </MediaPreviewShell>
  );
}
