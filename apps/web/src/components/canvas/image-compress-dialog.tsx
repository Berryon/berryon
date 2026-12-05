import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLImageShape, type TLShapeId, useEditor } from "tldraw";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { downloadBlob, fetchAsBlob, type ImageExportFormat } from "@/lib/download-utils";
import type { ImageMeta } from "@/lib/image-assets";
import {
  COMPRESS_FORMATS,
  COMPRESS_QUALITY_PRESETS,
  type CompressedImageResult,
  type CompressQualityPreset,
  DEFAULT_COMPRESS_QUALITY_PRESET,
  encodeCompressedImage,
  formatCompressBytes,
  getCompressedFileName,
  getCompressFormatLabel,
  getCompressQuality,
  getCompressSavingsPercent,
  getCompressSourceFormat,
  getDefaultCompressFormat,
  ImageCompressError,
  isCompressOutputLarger,
} from "@/lib/image-compress";
import { createCompressedCanvasCopy } from "@/lib/image-compress-handler";
import { cn } from "@/lib/utils";
import { PendingActionLabel } from "./pending-action-label";

interface ImageCompressDialogProps {
  projectId: string;
  shapeId: TLShapeId;
  onClose: () => void;
}

type SourceState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      url: string;
      blob: Blob;
      fileName: string;
      displayName: string;
      bytes: number;
      sourceFormat: ImageExportFormat | null;
      isAnimated: boolean;
    };

type EncodeState =
  | { status: "idle" }
  | { status: "encoding" }
  | { status: "error"; message: string }
  | ({ status: "ready" } & CompressedImageResult);

const SLIDER_MIN = 40;
const SLIDER_MAX = 100;

function getPresetForQuality(quality: number): CompressQualityPreset | null {
  const rounded = Math.round(quality * 100);
  const match = COMPRESS_QUALITY_PRESETS.find(
    (candidate) => Math.round(candidate.quality * 100) === rounded,
  );
  return match?.id ?? null;
}

export function ImageCompressDialog({ projectId, shapeId, onClose }: ImageCompressDialogProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const [source, setSource] = useState<SourceState>({ status: "loading" });
  const [targetFormat, setTargetFormat] = useState<ImageExportFormat | null>(null);
  const [quality, setQuality] = useState(
    getCompressQuality("jpg", DEFAULT_COMPRESS_QUALITY_PRESET) ?? 0.82,
  );
  const [encoded, setEncoded] = useState<EncodeState>({ status: "idle" });
  const [reloadToken, setReloadToken] = useState(0);
  const [encodeToken, setEncodeToken] = useState(0);
  const [saving, setSaving] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Load the source bytes once so the dialog can show exact bytes and default
  // the target format from the real source format.
  useEffect(() => {
    let cancelled = false;
    // Intentional retrigger: bumping reloadToken re-runs the source load.
    void reloadToken;
    setSource({ status: "loading" });
    setEncoded({ status: "idle" });
    setCreateError(null);
    setTargetFormat(null);

    const shape = editor.getShape(shapeId);
    if (shape?.type !== "image") {
      setSource({ status: "error", message: t("floatingToolbar.compressSourceLoadFailed") });
      return;
    }

    const imageShape = shape as TLImageShape;
    const meta = imageShape.meta as ImageMeta | undefined;
    const asset = imageShape.props.assetId ? editor.getAsset(imageShape.props.assetId) : null;
    const url = asset?.type === "image" ? asset.props.src : null;
    const fileName = meta?.originalFileName || meta?.name || "image";
    if (!url) {
      setSource({ status: "error", message: t("floatingToolbar.compressSourceLoadFailed") });
      return;
    }

    fetchAsBlob(url)
      .then((blob) => {
        if (cancelled) return;
        const sourceFormat = getCompressSourceFormat({ blob, fileName, url });
        const isAnimated =
          Boolean(asset?.type === "image" && asset.props.isAnimated) || blob.type === "image/gif";
        setSource({
          status: "ready",
          url,
          blob,
          fileName,
          displayName: meta?.name || fileName,
          bytes: blob.size,
          sourceFormat,
          isAnimated,
        });
        if (!isAnimated) setTargetFormat(getDefaultCompressFormat(sourceFormat));
      })
      .catch(() => {
        if (cancelled) return;
        setSource({ status: "error", message: t("floatingToolbar.compressSourceLoadFailed") });
      });

    return () => {
      cancelled = true;
    };
  }, [editor, reloadToken, shapeId, t]);

  // Re-encode with a short debounce; discard stale results.
  useEffect(() => {
    if (source.status !== "ready" || source.isAnimated || !targetFormat) return;
    let cancelled = false;
    // Intentional retrigger: bumping encodeToken re-runs the encode.
    void encodeToken;
    // Settings changed: never let the previous result be used for creation.
    setEncoded({ status: "idle" });

    const timer = window.setTimeout(() => {
      setEncoded({ status: "encoding" });
      encodeCompressedImage({
        blob: source.blob,
        format: targetFormat,
        quality: targetFormat === "png" ? undefined : quality,
      })
        .then((result) => {
          if (cancelled) return;
          setEncoded({ status: "ready", ...result });
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          const tooLarge = error instanceof ImageCompressError && error.code === "too-large";
          setEncoded({
            status: "error",
            message: t(
              tooLarge
                ? "floatingToolbar.compressTooLarge"
                : "floatingToolbar.compressEncodeFailed",
            ),
          });
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [encodeToken, quality, source, t, targetFormat]);

  // Keep canvas shortcuts from mutating the source while the dialog is open.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        if (!saving) onClose();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
      }
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [onClose, saving]);

  const handleCreate = async () => {
    if (
      saving ||
      !targetFormat ||
      source.status !== "ready" ||
      source.isAnimated ||
      encoded.status !== "ready"
    ) {
      return;
    }

    setSaving(true);
    setCreateError(null);
    try {
      const shape = editor.getShape(shapeId);
      if (shape?.type !== "image") {
        setCreateError(t("floatingToolbar.compressFailed"));
        return;
      }
      const newShapeId = await createCompressedCanvasCopy({
        editor,
        projectId,
        sourceShape: shape as TLImageShape,
        blob: encoded.blob,
        sourceFileName: source.fileName,
        format: targetFormat,
        width: encoded.width,
        height: encoded.height,
      });
      if (!newShapeId) return;

      const savings = getCompressSavingsPercent(source.bytes, encoded.bytes);
      const savingsLabel = savings >= 0 ? `−${savings}%` : `+${Math.abs(savings)}%`;
      toast.success(t("floatingToolbar.compressToast"), {
        description: `${formatCompressBytes(source.bytes)} → ${formatCompressBytes(encoded.bytes)} (${savingsLabel})`,
      });
      onClose();
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : t("floatingToolbar.compressFailed"));
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadFallback = () => {
    if (encoded.status !== "ready" || !targetFormat || source.status !== "ready") return;
    downloadBlob(encoded.blob, getCompressedFileName(source.fileName, targetFormat));
  };

  const sourceSubline =
    source.status === "ready"
      ? [
          source.sourceFormat ? getCompressFormatLabel(source.sourceFormat) : null,
          formatCompressBytes(source.bytes),
        ]
          .filter(Boolean)
          .join(" · ")
      : "";

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent
        hideCloseButton={saving}
        srDescription={t("floatingToolbar.compressFooter")}
        className="max-h-[calc(100dvh-32px)] w-[min(480px,calc(100vw-24px))] gap-4 overflow-y-auto overscroll-contain p-5"
        style={{ zIndex: 300 }}
        onEscapeKeyDown={(event) => event.preventDefault()}
      >
        <DialogTitle className="pr-8 text-base font-semibold">
          {t("floatingToolbar.compressTitle")}
        </DialogTitle>

        {source.status === "loading" ? (
          <div className="flex h-36 items-center justify-center">
            <BerryonLoader size="region" />
          </div>
        ) : null}

        {source.status === "error" ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{source.message}</p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>
                {t("floatingToolbar.compressCancel")}
              </Button>
              <Button variant="outline" onClick={() => setReloadToken((token) => token + 1)}>
                {t("floatingToolbar.compressRetry")}
              </Button>
            </div>
          </div>
        ) : null}

        {source.status === "ready" && source.isAnimated ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("floatingToolbar.compressAnimatedUnsupported")}
            </p>
            <div className="flex justify-end">
              <Button variant="ghost" onClick={onClose}>
                {t("floatingToolbar.compressCancel")}
              </Button>
            </div>
          </div>
        ) : null}

        {source.status === "ready" && !source.isAnimated ? (
          <>
            <div className="flex items-center gap-3 border-b border-border/70 pb-4">
              <CdnImage
                alt=""
                className="h-11 w-11 shrink-0 rounded-lg object-cover"
                src={source.url}
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{source.displayName}</div>
                <div className="mt-0.5 text-xs text-muted-foreground">{sourceSubline}</div>
              </div>
            </div>

            <section>
              <div className="mb-2 text-xs font-medium text-muted-foreground">
                {t("floatingToolbar.compressFormat")}
              </div>
              <fieldset className="m-0 grid min-w-0 grid-cols-3 gap-1 rounded-xl border-0 bg-muted/40 p-1">
                <legend className="sr-only">{t("floatingToolbar.compressFormat")}</legend>
                {COMPRESS_FORMATS.map((format) => {
                  const selected = targetFormat === format;
                  return (
                    <button
                      key={format}
                      type="button"
                      aria-pressed={selected}
                      disabled={saving}
                      onClick={() => setTargetFormat(format)}
                      className={cn(
                        "h-8 rounded-lg text-xs font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                        selected
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {getCompressFormatLabel(format)}
                    </button>
                  );
                })}
              </fieldset>
            </section>

            <section>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <span className="text-xs font-medium text-muted-foreground">
                  {t("floatingToolbar.compressQuality")}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {targetFormat === "png"
                    ? t("floatingToolbar.compressLossless")
                    : Math.round(quality * 100)}
                </span>
              </div>

              {targetFormat === "png" ? null : (
                <>
                  <input
                    type="range"
                    min={SLIDER_MIN}
                    max={SLIDER_MAX}
                    step={1}
                    value={Math.round(quality * 100)}
                    disabled={saving}
                    aria-label={t("floatingToolbar.compressQuality")}
                    onChange={(event) => setQuality(Number(event.target.value) / 100)}
                    className={cn(
                      "h-2 w-full cursor-pointer appearance-none rounded-full bg-border/70 outline-hidden transition-opacity focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover disabled:cursor-not-allowed disabled:opacity-50",
                      "[&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-border [&::-moz-range-thumb]:bg-primary",
                      "[&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-border [&::-webkit-slider-thumb]:bg-primary",
                    )}
                    style={{
                      background: `linear-gradient(to right, hsl(var(--primary)) 0%, hsl(var(--primary)) ${
                        ((Math.round(quality * 100) - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100
                      }%, hsl(var(--border) / 0.7) ${
                        ((Math.round(quality * 100) - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100
                      }%, hsl(var(--border) / 0.7) 100%)`,
                    }}
                  />
                  <div className="mt-2 flex items-center gap-1">
                    {COMPRESS_QUALITY_PRESETS.map((preset) => {
                      const selected = getPresetForQuality(quality) === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          aria-pressed={selected}
                          disabled={saving}
                          onClick={() =>
                            setQuality(getCompressQuality(targetFormat ?? "jpg", preset.id) ?? 0.82)
                          }
                          className={cn(
                            "h-7 rounded-full border px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                            selected
                              ? "border-primary/60 bg-primary/10 text-foreground"
                              : "border-border/70 text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {t(`floatingToolbar.compressQuality_${preset.id}`)}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            <section className="rounded-xl border border-border/70 bg-muted/25 p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">
                  {t("floatingToolbar.compressNewFile")}
                </span>
                <span className="flex items-center gap-2 text-sm font-semibold tabular-nums">
                  {encoded.status === "ready" ? (
                    <>
                      <span>{`≈ ${formatCompressBytes(encoded.bytes)}`}</span>
                      {isCompressOutputLarger(source.bytes, encoded.bytes) ? (
                        <span className="text-[11px] font-medium text-destructive">
                          {t("floatingToolbar.compressLarger")}
                        </span>
                      ) : (
                        <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-foreground">
                          −{getCompressSavingsPercent(source.bytes, encoded.bytes)}%
                        </span>
                      )}
                    </>
                  ) : encoded.status === "encoding" ? (
                    <BerryonLoader size="inline" />
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </span>
              </div>
              {encoded.status === "ready" && targetFormat ? (
                <div className="mt-1 text-xs text-muted-foreground">
                  {`${encoded.width} × ${encoded.height} · ${getCompressFormatLabel(targetFormat)}`}
                </div>
              ) : null}
              {encoded.status === "error" ? (
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className="text-xs text-destructive">{encoded.message}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEncodeToken((token) => token + 1)}
                  >
                    {t("floatingToolbar.compressRetry")}
                  </Button>
                </div>
              ) : null}
            </section>

            {createError ? (
              <div className="space-y-2">
                <p className="text-xs text-destructive">{createError}</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => void handleCreate()}>
                    {t("floatingToolbar.compressRetry")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={handleDownloadFallback}>
                    <DownloadSimpleIcon />
                    {t("floatingToolbar.compressDownloadFallback")}
                  </Button>
                </div>
              </div>
            ) : null}

            <p className="text-xs text-muted-foreground">
              {t("floatingToolbar.compressFooter")} · {t("floatingToolbar.compressNoCredits")}
            </p>

            <div className="flex justify-end gap-2">
              <Button variant="ghost" disabled={saving} onClick={onClose}>
                {t("floatingToolbar.compressCancel")}
              </Button>
              <Button
                aria-busy={saving}
                disabled={saving || encoded.status !== "ready"}
                onClick={() => void handleCreate()}
              >
                <PendingActionLabel
                  pending={saving}
                  label={t("floatingToolbar.compressCreate")}
                  pendingLabel={t("floatingToolbar.compressSaving")}
                  withOrbit
                />
              </Button>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
