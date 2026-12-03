import { ArrowCounterClockwise, DownloadSimple } from "@phosphor-icons/react";
import type { EditableLayer } from "@repo/shared";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { useRef, useState } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import type { LayerizeDraftLayer } from "@/lib/layerize-draft";
import { layerizePreviewCopy } from "../../data/locales/layerize-preview";
import type { MarketingLocale } from "../../lib/i18n";
import { downloadLayerFile, getEffectiveLayerTextAlign } from "../../lib/layerize-download";
import { getPreviewBounds, movePreviewLayerGeometry } from "../../lib/layerize-preview";
import type { LayerizeResultLayer } from "./layerize-tool-types";

type Props = {
  hasEdits: boolean;
  imageLoading?: "eager" | "lazy";
  layers: LayerizeResultLayer[];
  locale: MarketingLocale;
  onDownload?: () => void;
  onLayerChange: (patch: LayerizeDraftLayer) => void;
  onReset: () => void;
};

function textEditPatch(
  layer: LayerizeResultLayer,
  patch: Partial<Extract<EditableLayer, { kind: "text" }>>,
): LayerizeDraftLayer {
  if (layer.editable?.kind !== "text") return { index: layer.index };
  return { index: layer.index, editable: { ...layer.editable, ...patch }, textMode: "font" };
}

function vectorEditPatch(
  layer: LayerizeResultLayer,
  patch: Partial<Extract<EditableLayer, { kind: "vector" }>>,
): LayerizeDraftLayer {
  if (layer.editable?.kind !== "vector") return { index: layer.index };
  return { index: layer.index, editable: { ...layer.editable, ...patch } };
}

function layerContent(
  layer: LayerizeResultLayer,
  onImageError: () => void,
  imageLoading?: "eager" | "lazy",
) {
  const editable = layer.editable;
  const scaledPx = (value: number) =>
    layer.canvasSize ? `${(value / layer.canvasSize.width) * 100}cqw` : `${value}px`;
  const scaledRadius = (style: NonNullable<LayerizeResultLayer["imageStyle"]>) =>
    style.borderRadiusCorners?.map(scaledPx).join(" ") ?? scaledPx(style.borderRadius);
  if (editable?.kind === "vector") {
    let gradient = editable.color;
    if (editable.gradient) {
      const stops = editable.gradient.stops
        .map((stop) => `${stop.color} ${stop.offset * 100}%`)
        .join(", ");
      gradient =
        editable.gradient.kind === "radial"
          ? `radial-gradient(circle, ${stops})`
          : `linear-gradient(${editable.gradient.angle}deg, ${stops})`;
    }
    const shadow = editable.shadow
      ? `${editable.shadow.inset ? "inset " : ""}${scaledPx(editable.shadow.x)} ${scaledPx(editable.shadow.y)} ${scaledPx(editable.shadow.blur)} ${scaledPx(editable.shadow.spread)} ${editable.shadow.color}`
      : undefined;
    return (
      <div
        className="pointer-events-none h-full w-full"
        style={{
          background: gradient,
          border: `${scaledPx(editable.borderWidth)} solid ${editable.borderColor}`,
          borderRadius: scaledRadius(editable),
          boxShadow: shadow,
          boxSizing: "border-box",
        }}
      />
    );
  }
  if (editable?.kind === "text" && layer.textMode !== "svg") {
    const style: CSSProperties = {
      alignItems: editable.alignY,
      color: editable.color,
      display: "flex",
      fontFamily: editable.fontFamily,
      fontSize: scaledPx(editable.fontSize),
      fontStyle: editable.italic ? "italic" : undefined,
      fontWeight: editable.fontWeight,
      height: "100%",
      letterSpacing: scaledPx(editable.letterSpacing),
      lineHeight: editable.lineHeight,
      overflow: "hidden",
      textAlign: getEffectiveLayerTextAlign(editable),
      textDecoration: editable.underline ? "underline" : undefined,
      textTransform: editable.uppercase ? "uppercase" : undefined,
      whiteSpace: editable.noWrap ? "nowrap" : "pre-wrap",
      width: "100%",
    };
    return (
      <div className="pointer-events-none" style={style}>
        <span className="w-full">{editable.text}</span>
      </div>
    );
  }
  const imageStyle = layer.imageStyle;
  let imageBackground = imageStyle?.color;
  if (imageStyle?.gradient) {
    const stops = imageStyle.gradient.stops
      .map((stop) => `${stop.color} ${stop.offset * 100}%`)
      .join(", ");
    imageBackground =
      imageStyle.gradient.kind === "radial"
        ? `radial-gradient(circle, ${stops})`
        : `linear-gradient(${imageStyle.gradient.angle}deg, ${stops})`;
  }
  return (
    <div
      className="pointer-events-none h-full w-full overflow-hidden"
      style={{
        background: imageBackground,
        border: imageStyle
          ? `${scaledPx(imageStyle.borderWidth)} solid ${imageStyle.borderColor}`
          : undefined,
        borderRadius: imageStyle ? scaledRadius(imageStyle) : undefined,
        boxSizing: "border-box",
      }}
    >
      <CdnImage
        alt=""
        className="h-full w-full"
        draggable={false}
        loading={imageLoading}
        onError={onImageError}
        src={layer.url}
        style={{
          objectFit: layer.imageFit?.fit ?? "contain",
          objectPosition: `${layer.imageFit?.positionX ?? "center"} ${layer.imageFit?.positionY ?? "center"}`,
        }}
      />
    </div>
  );
}

export function LayerizePreview({
  hasEdits,
  imageLoading,
  layers,
  locale,
  onDownload,
  onLayerChange,
  onReset,
}: Props) {
  const copy = layerizePreviewCopy[locale];
  const visibleLayers = layers.filter((layer) => !layer.hidden);
  const [selected, setSelected] = useState(visibleLayers.at(-1)?.index ?? 0);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState(false);
  const [imageError, setImageError] = useState(false);
  const board = useRef<HTMLElement>(null);
  const drag = useRef<{
    pointerId: number;
    x: number;
    y: number;
    layer: LayerizeResultLayer;
  } | null>(null);
  const canvasSize = layers.find((layer) => layer.canvasSize)?.canvasSize;
  const background = layers.find((layer) => layer.type === "background") ?? layers[0];
  const aspect = canvasSize
    ? canvasSize.width / canvasSize.height
    : (background?.width || 1) / (background?.height || 1);
  const active = visibleLayers.find((layer) => layer.index === selected) ?? visibleLayers.at(-1);
  const label = (layer: LayerizeResultLayer) =>
    layer.name?.trim() ||
    (layer.type === "background" ? copy.background : `${copy.layer} ${layer.index + 1}`);

  const moveLayer = (layer: LayerizeResultLayer, dx: number, dy: number) => {
    onLayerChange({ index: layer.index, ...movePreviewLayerGeometry(layer, dx, dy) });
  };

  const onPointerMove = (event: ReactPointerEvent) => {
    const start = drag.current;
    const rect = board.current?.getBoundingClientRect();
    if (!start || start.pointerId !== event.pointerId || !rect?.width || !rect.height) return;
    moveLayer(
      start.layer,
      (event.clientX - start.x) / rect.width,
      (event.clientY - start.y) / rect.height,
    );
  };

  async function downloadSelected() {
    if (!active || downloading) return;
    setDownloading(true);
    onDownload?.();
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
        <div className="public-tool-preview layerize-checker flex min-w-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background">
          <section
            aria-label={copy.preview}
            className="relative w-full overflow-hidden"
            ref={board}
            style={{
              aspectRatio: aspect,
              containerType: "inline-size",
              maxWidth: `min(100%, ${28 * aspect}rem, calc(var(--public-tool-preview-height, min(26.25rem, 60dvh)) * ${aspect}))`,
            }}
          >
            {visibleLayers.map((layer) => {
              const box = getPreviewBounds(layer);
              const layerStyle: CSSProperties = {
                height: `${box.h * 100}%`,
                left: `${box.x * 100}%`,
                top: `${box.y * 100}%`,
                width: `${box.w * 100}%`,
                zIndex: layer.zOrder,
              };
              return (
                <div className="absolute" key={layer.index} style={layerStyle}>
                  {layerContent(layer, () => setImageError(true), imageLoading)}
                  <button
                    aria-label={label(layer)}
                    aria-pressed={selected === layer.index}
                    className="absolute inset-0 touch-none select-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px]"
                    onClick={() => setSelected(layer.index)}
                    onKeyDown={(event) => {
                      const directions: Record<string, { x: number; y: number }> = {
                        ArrowLeft: { x: -1, y: 0 },
                        ArrowRight: { x: 1, y: 0 },
                        ArrowUp: { x: 0, y: -1 },
                        ArrowDown: { x: 0, y: 1 },
                      };
                      const direction = directions[event.key];
                      if (!direction) return;
                      event.preventDefault();
                      const step = event.shiftKey ? 0.05 : 0.01;
                      moveLayer(layer, direction.x * step, direction.y * step);
                    }}
                    onLostPointerCapture={() => {
                      drag.current = null;
                    }}
                    onPointerCancel={() => {
                      drag.current = null;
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
                        layer,
                      };
                    }}
                    onPointerMove={onPointerMove}
                    onPointerUp={() => {
                      drag.current = null;
                    }}
                    style={{
                      boxShadow:
                        selected === layer.index
                          ? "inset 0 0 0 2px var(--color-primary)"
                          : undefined,
                      cursor: "grab",
                    }}
                    type="button"
                  />
                </div>
              );
            })}
          </section>
        </div>
        <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-background">
          <div className="flex items-center justify-between border-border border-b px-3 py-2 text-xs text-muted-foreground">
            <span>{copy.layers}</span>
            <span>{visibleLayers.length}</span>
          </div>
          <section
            aria-label={copy.layers}
            className="max-h-80 overflow-y-auto overscroll-contain @min-[560px]:max-h-96"
          >
            {[...visibleLayers].reverse().map((layer) => (
              <button
                aria-pressed={selected === layer.index}
                className={`flex min-h-14 w-full items-center gap-2 border-border border-b px-2 py-2 text-left text-xs last:border-b-0 hover:bg-muted ${selected === layer.index ? "bg-muted font-semibold" : ""}`}
                key={layer.index}
                onClick={() => setSelected(layer.index)}
                title={label(layer)}
                type="button"
              >
                <span className="layerize-checker grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded">
                  {layer.editable?.kind === "text" ? (
                    copy.text
                  ) : layer.editable?.kind === "vector" ? (
                    copy.vector
                  ) : (
                    <CdnImage
                      alt=""
                      className="h-full w-full object-contain"
                      loading={imageLoading}
                      src={layer.url}
                    />
                  )}
                </span>
                <span className="truncate">{label(layer)}</span>
              </button>
            ))}
          </section>
        </div>
      </div>

      {active?.editable?.kind === "text" ? (
        <div className="mt-3 grid gap-3 rounded-xl border border-border bg-background p-3 sm:grid-cols-[1fr_auto]">
          <label className="grid gap-1 text-xs">
            <span>{copy.textContent}</span>
            <textarea
              className="public-tool-textarea rounded-md border border-border bg-background p-2"
              value={active.editable.text}
              onChange={(event) =>
                onLayerChange(textEditPatch(active, { text: event.target.value }))
              }
            />
          </label>
          <label className="grid content-start gap-1 text-xs">
            <span>{copy.textColor}</span>
            <input
              aria-label={copy.textColor}
              className="h-10 w-16"
              type="color"
              value={active.editable.color.slice(0, 7)}
              onChange={(event) =>
                onLayerChange(textEditPatch(active, { color: event.target.value }))
              }
            />
          </label>
        </div>
      ) : null}
      {active?.editable?.kind === "vector" ? (
        <label className="mt-3 flex items-center gap-3 rounded-xl border border-border bg-background p-3 text-xs">
          <span>{copy.vectorFill}</span>
          <input
            aria-label={copy.vectorFill}
            className="h-10 w-16"
            type="color"
            value={active.editable.color.slice(0, 7)}
            onChange={(event) =>
              onLayerChange(
                vectorEditPatch(active, { color: event.target.value, gradient: undefined }),
              )
            }
          />
        </label>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={!hasEdits} onClick={onReset} size="sm" variant="outline">
          <ArrowCounterClockwise />
          {copy.resetAll}
        </Button>
        <Button
          aria-label={copy.download}
          aria-busy={downloading}
          disabled={!active || downloading}
          onClick={() => void downloadSelected()}
          size="sm"
          variant="outline"
        >
          {downloading ? <BerryonLoader size="inline" label={copy.download} /> : <DownloadSimple />}
          {copy.download}
        </Button>
      </div>
      <p className="mt-3 text-muted-foreground text-xs leading-5">{copy.hint}</p>
      {error || imageError ? (
        <p className="mt-2 text-destructive text-xs" role="alert">
          {error ? copy.failed : copy.imageFailed}
        </p>
      ) : null}
    </div>
  );
}
