import { ArrowCounterClockwise, DownloadSimple, SpinnerGap } from "@phosphor-icons/react";
import { Fragment, useRef, useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { layerizePreviewCopy } from "../../data/locales/layerize-preview";
import type { MarketingLocale } from "../../lib/i18n";
import { downloadLayerFile } from "../../lib/layerize-download";
import { movePreviewLayer } from "../../lib/layerize-preview";
import type { LayerizeResultLayer } from "./layerize-tool-types";

type Position = { x: number; y: number };

export function LayerizePreview({
  layers,
  locale,
}: {
  layers: LayerizeResultLayer[];
  locale: MarketingLocale;
}) {
  const copy = layerizePreviewCopy[locale];
  const [selected, setSelected] = useState(layers.at(-1)?.index ?? 0);
  const [positions, setPositions] = useState<Record<number, Position>>({});
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState(false);
  const [imageError, setImageError] = useState(false);
  const board = useRef<HTMLElement>(null);
  const drag = useRef<{
    pointerId: number;
    x: number;
    y: number;
    bounds: { x: number; y: number; w: number; h: number };
  } | null>(null);
  const background = layers.find((layer) => layer.type === "background") ?? layers[0];
  const aspect = (background?.width || 1) / (background?.height || 1);
  const active = layers.find((layer) => layer.index === selected);
  const label = (layer: LayerizeResultLayer) =>
    layer.name?.trim() ||
    (layer.type === "background" ? copy.background : `${copy.layer} ${layer.index + 1}`);
  const bounds = (layer: LayerizeResultLayer) => ({
    ...(layer.bbox ?? { x: 0, y: 0, w: 1, h: 1 }),
    ...positions[layer.index],
  });

  async function downloadSelected() {
    if (!active || downloading) return;
    setDownloading(true);
    setError(false);
    try {
      await downloadLayerFile(active);
    } catch {
      setError(true);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="@container" data-testid="layerize-preview">
      <div className="grid gap-3 @min-[560px]:grid-cols-[minmax(0,1fr)_11rem]">
        <div className="layerize-checker flex min-w-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background">
          <section
            ref={board}
            className="relative w-full overflow-hidden"
            style={{ aspectRatio: aspect, maxWidth: `${28 * aspect}rem` }}
            aria-label={copy.preview}
          >
            {layers.map((layer) => {
              const box = bounds(layer);
              return (
                <Fragment key={`${layer.index}-${layer.url}`}>
                  <CdnImage
                    src={layer.url}
                    alt=""
                    draggable={false}
                    onError={() => setImageError(true)}
                    className="pointer-events-none absolute"
                    style={{
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                    }}
                  />
                  <button
                    type="button"
                    aria-label={label(layer)}
                    aria-pressed={selected === layer.index}
                    className="absolute touch-none select-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px]"
                    style={{
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                      cursor: "grab",
                      zIndex: selected === layer.index ? layers.length + 1 : 1,
                      boxShadow:
                        selected === layer.index
                          ? "inset 0 0 0 2px var(--color-primary)"
                          : undefined,
                    }}
                    onPointerDown={(event) => {
                      if (event.button !== 0) return;
                      event.preventDefault();
                      event.currentTarget.focus({ preventScroll: true });
                      event.currentTarget.setPointerCapture(event.pointerId);
                      setSelected(layer.index);
                      drag.current = {
                        pointerId: event.pointerId,
                        x: event.clientX,
                        y: event.clientY,
                        bounds: box,
                      };
                    }}
                    onPointerMove={(event) => {
                      const start = drag.current;
                      const rect = board.current?.getBoundingClientRect();
                      if (
                        !start ||
                        start.pointerId !== event.pointerId ||
                        !rect?.width ||
                        !rect.height
                      )
                        return;
                      const next = movePreviewLayer(
                        start.bounds,
                        (event.clientX - start.x) / rect.width,
                        (event.clientY - start.y) / rect.height,
                      );
                      setPositions((current) => ({ ...current, [layer.index]: next }));
                    }}
                    onPointerUp={() => {
                      drag.current = null;
                    }}
                    onPointerCancel={() => {
                      const start = drag.current;
                      if (start)
                        setPositions((current) => ({
                          ...current,
                          [layer.index]: { x: start.bounds.x, y: start.bounds.y },
                        }));
                      drag.current = null;
                    }}
                    onLostPointerCapture={() => {
                      drag.current = null;
                    }}
                    onKeyDown={(event) => {
                      const directions: Record<string, Position> = {
                        ArrowLeft: { x: -1, y: 0 },
                        ArrowRight: { x: 1, y: 0 },
                        ArrowUp: { x: 0, y: -1 },
                        ArrowDown: { x: 0, y: 1 },
                      };
                      const direction = directions[event.key];
                      if (!direction) return;
                      event.preventDefault();
                      const step = event.shiftKey ? 0.05 : 0.01;
                      setSelected(layer.index);
                      setPositions((current) => ({
                        ...current,
                        [layer.index]: movePreviewLayer(
                          box,
                          direction.x * step,
                          direction.y * step,
                        ),
                      }));
                    }}
                  ></button>
                </Fragment>
              );
            })}
          </section>
        </div>
        <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-background">
          <div className="flex items-center justify-between border-border border-b px-3 py-2 text-xs text-muted-foreground">
            <span>{copy.layers}</span>
            <span>{layers.length}</span>
          </div>
          <section
            className="max-h-80 overflow-y-auto overscroll-contain @min-[560px]:max-h-96"
            aria-label={copy.layers}
          >
            {[...layers].reverse().map((layer) => (
              <button
                key={layer.index}
                type="button"
                aria-pressed={selected === layer.index}
                title={label(layer)}
                onClick={() => setSelected(layer.index)}
                className={`flex min-h-14 w-full items-center gap-2 border-border border-b px-2 py-2 text-left text-xs last:border-b-0 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px] ${selected === layer.index ? "bg-muted font-semibold" : ""}`}
              >
                <CdnImage
                  src={layer.url}
                  alt=""
                  className="layerize-checker h-9 w-9 shrink-0 rounded object-contain"
                />
                <span className="truncate">{label(layer)}</span>
              </button>
            ))}
          </section>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setPositions({})}
          disabled={!Object.keys(positions).length}
        >
          <ArrowCounterClockwise />
          {copy.reset}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void downloadSelected()}
          disabled={!active || downloading}
        >
          {downloading ? <SpinnerGap className="animate-spin" /> : <DownloadSimple />}
          {copy.download}
        </Button>
      </div>
      <p className="mt-3 text-muted-foreground text-xs leading-5">{copy.hint}</p>
      {error || imageError ? (
        <p role="alert" className="mt-2 text-destructive text-xs">
          {error ? copy.failed : copy.imageFailed}
        </p>
      ) : null}
    </div>
  );
}
