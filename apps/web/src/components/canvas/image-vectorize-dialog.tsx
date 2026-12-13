import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type TLImageShape, type TLShapeId, useEditor } from "tldraw";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { downloadBlob, fetchAsBlob } from "@/lib/download-utils";
import type { ImageMeta } from "@/lib/image-assets";
import { formatCompressBytes } from "@/lib/image-compress";
import type { InkvecProgress } from "@/lib/svg/inkvec.worker";
import { InkvecClient, type InkvecResult } from "@/lib/svg/inkvec-client";
import {
  type InkvecPresetId,
  type InkvecRestoreMode,
  isAnimatedImageBytes,
  placeVectorizedSvgOnCanvas,
} from "@/lib/svg/inkvec-presets";
import { cn } from "@/lib/utils";

interface Props {
  projectId: string;
  shapeId: TLShapeId;
  onClose: () => void;
  client?: Pick<InkvecClient, "trace" | "dispose">;
}
type Source =
  | { status: "loading" | "error" | "animated" }
  | { status: "ready"; blob: Blob; url: string; baseName: string; mimeType: string };
type View = "compare" | "vector" | "original";
type Backdrop = "checkerboard" | "dark" | "light";

function Choices<T extends string | number>({
  label,
  values,
  selected,
  onChange,
  display,
}: {
  label: string;
  values: readonly T[];
  selected: T;
  onChange: (value: T) => void;
  display: (value: T) => string;
}) {
  return (
    <fieldset className="flex min-w-0 flex-wrap gap-0.5 rounded-xl bg-muted/60 p-1">
      <legend className="sr-only">{label}</legend>
      {values.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === selected}
          className={cn(
            "h-7 grow rounded-lg px-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring",
            value === selected
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
          onClick={() => onChange(value)}
        >
          {display(value)}
        </button>
      ))}
    </fieldset>
  );
}

function Preview({
  url,
  svgText,
  progress,
}: {
  url: string;
  svgText?: string;
  progress: InkvecProgress | null;
}) {
  const { t } = useTranslation("canvas");
  const [view, setView] = useState<View>("compare");
  const [zoom, setZoom] = useState(1);
  const [backdrop, setBackdrop] = useState<Backdrop>("checkerboard");
  const viewport = useRef<HTMLDivElement>(null);
  const vectorUrl = useMemo(
    () => (svgText ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}` : null),
    [svgText],
  );
  const split = view === "compare" && !!vectorUrl;
  useLayoutEffect(() => {
    const node = viewport.current;
    if (node) {
      node.scrollLeft = (node.clientWidth * (zoom - 1)) / 2;
      node.scrollTop = (node.clientHeight * (zoom - 1)) / 2;
    }
  }, [zoom]);
  const checker = "linear-gradient(45deg,#e5e7eb 25%,transparent 25%,transparent 75%,#e5e7eb 75%)";
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Choices<View>
          label={t("floatingToolbar.vectorizeView")}
          values={["compare", "vector", "original"]}
          selected={view}
          onChange={setView}
          display={(id) => t(`floatingToolbar.vectorize_${id}`)}
        />
        <Choices<number>
          label={t("floatingToolbar.vectorizeZoom")}
          values={[1, 2, 4]}
          selected={zoom}
          onChange={setZoom}
          display={(zoom) => t("floatingToolbar.vectorizeScale", { zoom })}
        />
        <Choices<Backdrop>
          label={t("floatingToolbar.vectorizeBackdrop")}
          values={["checkerboard", "dark", "light"]}
          selected={backdrop}
          onChange={setBackdrop}
          display={(id) => t(`floatingToolbar.vectorize_${id}`)}
        />
      </div>
      <div className="relative overflow-hidden rounded-xl border border-border/70">
        <div
          ref={viewport}
          className="h-[clamp(190px,42dvh,420px)] overflow-auto overscroll-contain"
          style={
            backdrop === "checkerboard"
              ? {
                  backgroundColor: "#fff",
                  backgroundImage: `${checker},${checker}`,
                  backgroundSize: "20px 20px",
                  backgroundPosition: "0 0, 10px 10px",
                }
              : { backgroundColor: backdrop === "dark" ? "#18181b" : "#fff" }
          }
        >
          <div
            className="relative size-full origin-top-left"
            style={{ transform: `scale(${zoom})` }}
          >
            {(view !== "vector" || !vectorUrl) && (
              <CdnImage
                src={url}
                alt={t("floatingToolbar.vectorize_original")}
                className="absolute inset-0 size-full object-contain"
                style={{ clipPath: split ? "inset(0 50% 0 0)" : undefined }}
              />
            )}
            {view !== "original" && vectorUrl && (
              // cdn-image-ok: local data:image/svg+xml vector preview
              <img
                src={vectorUrl}
                alt={t("floatingToolbar.vectorize_vector")}
                className="absolute inset-0 size-full object-contain"
                style={{ clipPath: split ? "inset(0 0 0 50%)" : undefined }}
              />
            )}
            {split && (
              <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-black/40 shadow-[1px_0_white]" />
            )}
          </div>
        </div>
        {split && (
          <div className="pointer-events-none absolute inset-x-3 top-3 flex justify-between text-xs font-medium">
            <span className="rounded-md bg-popover/90 px-2 py-1 shadow-sm">
              {t("floatingToolbar.vectorize_original")}
            </span>
            <span className="rounded-md bg-popover/90 px-2 py-1 shadow-sm">
              {t("floatingToolbar.vectorize_vector")}
            </span>
          </div>
        )}
        {progress && (
          <div
            role="status"
            className="pointer-events-none absolute inset-x-3 bottom-3 mx-auto w-fit max-w-[90%] rounded-xl bg-popover/95 px-3 py-2 text-xs shadow-md"
          >
            <div className="flex flex-wrap items-center gap-2">
              <BerryonLoader size="inline" />
              {t(`floatingToolbar.vectorize_${progress.stage}`)}
              {"receivedBytes" in progress && (
                <span className="tabular-nums text-muted-foreground">
                  {t("floatingToolbar.vectorizeProgress", {
                    received: formatCompressBytes(progress.receivedBytes),
                    total: formatCompressBytes(progress.totalBytes),
                  })}
                </span>
              )}
            </div>
            {"receivedBytes" in progress && (
              <progress
                className="mt-2 block h-1 w-full accent-primary"
                value={progress.receivedBytes}
                max={progress.totalBytes}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function ImageVectorizeDialog({ projectId, shapeId, onClose, client: provided }: Props) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const [client] = useState(() => provided ?? new InkvecClient());
  const [source, setSource] = useState<Source>({ status: "loading" });
  const [reload, setReload] = useState(0);
  const [retry, setRetry] = useState(0);
  const [preset, setPreset] = useState<InkvecPresetId>("color");
  const [restoreMode, setRestoreMode] = useState<InkvecRestoreMode>("smart");
  const [transparentBackground, setTransparent] = useState(false);
  const [progress, setProgress] = useState<InkvecProgress | null>(null);
  const [result, setResult] = useState<InkvecResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [placeError, setPlaceError] = useState(false);
  useEffect(() => () => client.dispose(), [client]);

  useEffect(() => {
    void reload;
    void projectId;
    setSource({ status: "loading" });
    setResult(null);
    const shape = editor.getShape<TLImageShape>(shapeId);
    const asset =
      shape?.type === "image" && shape.props.assetId ? editor.getAsset(shape.props.assetId) : null;
    if (shape?.type !== "image" || asset?.type !== "image" || !asset.props.src) {
      setSource({ status: "error" });
      return;
    }
    if (asset.props.isAnimated || asset.props.mimeType === "image/gif") {
      setSource({ status: "animated" });
      return;
    }
    const url = asset.props.src;
    const meta = shape.meta as ImageMeta;
    const name = meta.originalFileName || meta.name || asset.props.name;
    const baseName = name?.replace(/\.[^./\\]+$/, "") || t("floatingToolbar.vectorize");
    const controller = new AbortController();
    fetchAsBlob(url, url.startsWith("data:") ? undefined : controller.signal)
      .then(async (blob) => {
        if (controller.signal.aborted) return;
        const mimeType = blob.type.startsWith("image/") ? blob.type : (asset.props.mimeType ?? "");
        const header = new Uint8Array(await blob.slice(0, 65_536).arrayBuffer());
        if (controller.signal.aborted) return;
        if (/^image\/gif\b/i.test(mimeType) || isAnimatedImageBytes(header)) {
          setSource({ status: "animated" });
          return;
        }
        setSource({ status: "ready", url, blob, baseName, mimeType });
      })
      .catch(() => {
        if (!controller.signal.aborted) setSource({ status: "error" });
      });
    return () => controller.abort();
  }, [editor, projectId, shapeId, t, reload]);

  useEffect(() => {
    void retry;
    setFailed(false);
    setPlaceError(false);
    if (source.status !== "ready") return;
    let current = true;
    setProgress({ stage: "tracing" });
    const { blob, mimeType } = source;
    client
      .trace({ blob, mimeType, preset, transparentBackground, restoreMode }, (p) => {
        if (current) setProgress(p);
      })
      .then((output) => {
        if (current) setResult(output);
      })
      .catch((error) => {
        if (current && error?.name !== "AbortError") setFailed(true);
      })
      .finally(() => {
        if (current) setProgress(null);
      });
    return () => {
      current = false;
    };
  }, [client, source, preset, transparentBackground, restoreMode, retry]);

  function place() {
    if (!result || source.status !== "ready") return;
    try {
      placeVectorizedSvgOnCanvas({
        editor,
        sourceShapeId: shapeId,
        svgText: result.svgText,
        baseName: source.baseName,
      });
      onClose();
    } catch {
      setPlaceError(true);
    }
  }

  const caption =
    restoreMode === "off"
      ? "vectorizeDenoiseOff"
      : result?.denoiseOutcome === "skipped-clean"
        ? "vectorizeDenoiseSkippedClean"
        : result?.denoiseOutcome === "restored"
          ? "vectorizeDenoiseApplied"
          : "vectorizeDenoiseHint";

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        style={{ zIndex: 300, maxWidth: 780 }}
        className="max-h-[calc(100dvh-32px)] w-[min(780px,calc(100vw-24px))] gap-4 overflow-y-auto overscroll-contain p-5"
        closeLabel={t("floatingToolbar.vectorizeClose")}
        srDescription={t("floatingToolbar.vectorizeDescription")}
      >
        <DialogTitle className="pr-8 text-base font-semibold">
          {t("floatingToolbar.vectorize")}
        </DialogTitle>
        {source.status === "loading" && (
          <div className="flex h-36 items-center justify-center gap-2 text-sm">
            <BerryonLoader size="region" />
            {t("floatingToolbar.vectorizeLoading")}
          </div>
        )}
        {source.status === "error" && (
          <div className="flex items-center justify-between gap-3 text-sm" role="alert">
            {t("floatingToolbar.vectorizeSourceError")}
            <Button variant="outline" onClick={() => setReload((n) => n + 1)}>
              {t("floatingToolbar.vectorizeRetry")}
            </Button>
          </div>
        )}
        {source.status === "animated" && (
          <p className="text-sm text-muted-foreground">{t("floatingToolbar.vectorizeAnimated")}</p>
        )}
        {source.status === "ready" && (
          <>
            <Preview url={source.url} svgText={result?.svgText} progress={progress} />
            {failed && (
              <div
                className="flex items-center justify-between gap-2 text-sm text-destructive"
                role="alert"
              >
                {t("floatingToolbar.vectorizeFailed")}
                <Button variant="outline" size="sm" onClick={() => setRetry((n) => n + 1)}>
                  {t("floatingToolbar.vectorizeRetry")}
                </Button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Choices<InkvecPresetId>
                label={t("floatingToolbar.vectorizePreset")}
                values={["color", "detail", "monochrome", "compact"]}
                selected={preset}
                onChange={setPreset}
                display={(id) => t(`floatingToolbar.vectorize_${id}`)}
              />
              <label htmlFor="inkvec-transparent" className="flex items-center gap-2 text-sm">
                {t("floatingToolbar.vectorizeTransparent")}
                <Switch
                  id="inkvec-transparent"
                  checked={transparentBackground}
                  onCheckedChange={setTransparent}
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-sm font-medium">{t("floatingToolbar.vectorizeDenoiser")}</span>
              <Choices<InkvecRestoreMode>
                label={t("floatingToolbar.vectorizeDenoiser")}
                values={["smart", "on", "off"]}
                selected={restoreMode}
                onChange={setRestoreMode}
                display={(id) => t(`floatingToolbar.vectorize_${id}`)}
              />
              <span className="text-xs text-muted-foreground">
                {t(`floatingToolbar.${caption}`)}
              </span>
            </div>
            {placeError && (
              <p role="alert" className="text-sm text-destructive">
                {t("floatingToolbar.vectorizePlaceError")}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-full bg-muted px-2 py-1 font-medium text-foreground">
                  {t("floatingToolbar.vectorizeLocal")}
                </span>
                {result &&
                  t("floatingToolbar.vectorizeMetrics", {
                    count: result.pathCount,
                    pathCount: result.pathCount,
                    sizeLabel: formatCompressBytes(result.byteSize),
                  })}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={!result || Boolean(progress)}
                  onClick={() => {
                    if (result)
                      downloadBlob(
                        new Blob([result.svgText], { type: "image/svg+xml" }),
                        `${source.baseName}.svg`,
                      );
                  }}
                >
                  <DownloadSimpleIcon />
                  {t("floatingToolbar.vectorizeDownload")}
                </Button>
                <Button disabled={!result || Boolean(progress)} onClick={place}>
                  {t("floatingToolbar.vectorizePlace")}
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
