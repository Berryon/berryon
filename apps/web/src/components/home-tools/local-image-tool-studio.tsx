import {
  ArrowCounterClockwise,
  ArrowRight,
  DownloadSimple,
  Sparkle,
  UploadSimple,
  WarningCircle,
} from "@phosphor-icons/react";
import { type DragEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchAsBlob } from "@/lib/download-utils";
import { cn } from "@/lib/utils";
import {
  BROWSER_IMAGE_FORMAT_LABELS,
  type BrowserImageFormat,
} from "../../../marketing/data/browser-image-tools";
import {
  type BrowserImageInput,
  type BrowserImageOutput,
  type CropOptions,
  compressImage,
  convertImage,
  cropImage,
  loadBrowserImageFiles,
  resizeImage,
  revokeBrowserImageInput,
  revokeBrowserImageOutput,
} from "../../../marketing/lib/browser-image-tools";
import { downloadBlob, formatImageToolBytes } from "../../../marketing/lib/image-tools";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { getHomeToolBySlug, type LocalBrowserToolSlug } from "./home-tool-catalog";

const FORMAT_OPTIONS: readonly BrowserImageFormat[] = ["image/webp", "image/jpeg", "image/png"];
const COMPRESS_FORMATS: readonly BrowserImageFormat[] = ["image/webp", "image/jpeg"];

const CROP_RATIOS = ["1", "0.8", "0.75", "1.7777777778", "0.5625", "original"] as const;
const CROP_POSITIONS: readonly CropOptions["position"][] = [
  "center",
  "top",
  "bottom",
  "left",
  "right",
];

const RESIZE_PRESETS = [
  { label: "1080px", width: "1080", height: "", scale: "100" },
  { label: "1920px", width: "1920", height: "", scale: "100" },
  { label: "800px", width: "800", height: "", scale: "100" },
  { label: "50%", width: "", height: "", scale: "50" },
] as const;

type Props = {
  slug: LocalBrowserToolSlug;
};

function defaultFormatFor(slug: LocalBrowserToolSlug): BrowserImageFormat {
  switch (slug) {
    case "image-compressor":
    case "image-converter":
      return "image/webp";
    case "image-resizer":
    case "batch-image-cropper":
      return "image/png";
  }
}

function numericOrNull(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function computeSavingsPercent(inputBytes: number, outputBytes: number) {
  if (inputBytes <= 0 || outputBytes >= inputBytes) return null;
  const saved = Math.round(((inputBytes - outputBytes) / inputBytes) * 100);
  return saved > 0 ? saved : null;
}

export function LocalImageToolStudio({ slug }: Props) {
  const { t } = useTranslation("app", { keyPrefix: "homeTools" });
  const tool = getHomeToolBySlug(slug);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputsRef = useRef<BrowserImageInput[]>([]);
  const outputsRef = useRef<BrowserImageOutput[]>([]);

  const [inputs, setInputs] = useState<BrowserImageInput[]>([]);
  const [outputs, setOutputs] = useState<BrowserImageOutput[]>([]);
  const [outputFormat, setOutputFormat] = useState<BrowserImageFormat>(() =>
    defaultFormatFor(slug),
  );
  const [quality, setQuality] = useState(slug === "image-compressor" ? 0.72 : 0.9);
  const [resizeWidth, setResizeWidth] = useState("1080");
  const [resizeHeight, setResizeHeight] = useState("");
  const [resizeScale, setResizeScale] = useState("100");
  const [keepAspectRatio, setKeepAspectRatio] = useState(true);
  const [aspectRatio, setAspectRatio] = useState<string>("1");
  const [cropPosition, setCropPosition] = useState<CropOptions["position"]>("center");
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const replaceOutputs = useCallback((next: BrowserImageOutput[]) => {
    for (const item of outputsRef.current) revokeBrowserImageOutput(item);
    outputsRef.current = next;
    setOutputs(next);
  }, []);

  const replaceInputs = useCallback(
    (next: BrowserImageInput[]) => {
      for (const item of inputsRef.current) revokeBrowserImageInput(item);
      inputsRef.current = next;
      setInputs(next);
      replaceOutputs([]);
    },
    [replaceOutputs],
  );

  useEffect(
    () => () => {
      for (const item of inputsRef.current) revokeBrowserImageInput(item);
      for (const item of outputsRef.current) revokeBrowserImageOutput(item);
    },
    [],
  );

  const totalInputBytes = useMemo(
    () => inputs.reduce((sum, item) => sum + item.file.size, 0),
    [inputs],
  );

  const handleFiles = useCallback(
    async (files: FileList | File[] | null) => {
      if (!files || files.length === 0 || isProcessing) return;
      setErrorMessage(null);
      try {
        const loaded = await loadBrowserImageFiles(files);
        if (loaded.length === 0) {
          setErrorMessage(t("local.invalidFile"));
          return;
        }
        replaceInputs(loaded);
      } catch {
        setErrorMessage(t("local.invalidFile"));
      }
    },
    [isProcessing, replaceInputs, t],
  );

  async function handleTrySample() {
    if (!tool || loadingSample || isProcessing) return;
    setLoadingSample(true);
    setErrorMessage(null);
    try {
      const blob = await fetchAsBlob(marketingAssetUrl(tool.sampleSrc));
      const file = new File([blob], tool.sampleFileName, { type: blob.type || "image/webp" });
      await handleFiles([file]);
    } catch {
      setErrorMessage(t("stage.sampleLoadError"));
    } finally {
      setLoadingSample(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    void handleFiles(event.dataTransfer.files);
  }

  function handleReset() {
    if (isProcessing) return;
    replaceInputs([]);
    setErrorMessage(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function processAll() {
    if (inputs.length === 0 || isProcessing) return;
    setIsProcessing(true);
    setErrorMessage(null);
    const created: BrowserImageOutput[] = [];
    try {
      for (const input of inputs) {
        let output: BrowserImageOutput;
        switch (slug) {
          case "image-resizer":
            output = await resizeImage(
              input,
              {
                width: numericOrNull(resizeWidth),
                height: numericOrNull(resizeHeight),
                scale: Number(resizeScale) || 100,
                keepAspectRatio,
              },
              outputFormat,
              quality,
            );
            break;
          case "batch-image-cropper":
            output = await cropImage(
              input,
              {
                aspectRatio: aspectRatio === "original" ? null : Number(aspectRatio) || 1,
                position: cropPosition,
              },
              outputFormat,
              quality,
            );
            break;
          case "image-compressor":
            output = await compressImage(input, outputFormat, quality);
            break;
          case "image-converter":
            output = await convertImage(input, outputFormat, quality);
            break;
        }
        created.push(output);
      }
      replaceOutputs(created);
    } catch {
      for (const item of created) revokeBrowserImageOutput(item);
      setErrorMessage(t("local.processFailed"));
    } finally {
      setIsProcessing(false);
    }
  }

  function downloadAll() {
    for (const output of outputs) {
      downloadBlob(output.blob, output.fileName);
    }
  }

  const guide = t(`local.guides.${slug}`, { returnObjects: true }) as {
    badge: string;
    headline: string;
    summary: string;
    beforeTag: string;
    afterTag: string;
    steps: string[];
  };

  function renderVisualStage() {
    if (outputs.length > 0) {
      return (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {t("stage.resultBadge")}
              </span>
              <span className="text-xs font-medium text-foreground">
                {t("local.outputHeading")} ({outputs.length})
              </span>
            </div>
            {outputs.length > 1 && (
              <Button size="sm" onClick={downloadAll}>
                <DownloadSimple size={14} />
                {t("local.downloadAll", { count: outputs.length })}
              </Button>
            )}
          </div>

          <div
            className={cn("grid gap-3", outputs.length === 1 ? "grid-cols-1" : "sm:grid-cols-2")}
          >
            {outputs.map((output, index) => {
              const source = inputs[index];
              const savedPercent = source
                ? computeSavingsPercent(source.file.size, output.blob.size)
                : null;
              return (
                <article
                  key={output.id}
                  data-local-tool-output
                  className="overflow-hidden rounded-xl border border-border/75 bg-card"
                >
                  <div className="flex aspect-[4/3] items-center justify-center bg-muted/40 p-2.5">
                    {output.url && (
                      <CdnImage
                        src={output.url}
                        alt={output.fileName}
                        className="max-h-full max-w-full rounded-md object-contain"
                      />
                    )}
                  </div>
                  <div className="grid gap-2.5 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {output.fileName}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        {output.width && output.height && (
                          <span className="font-mono">
                            {output.width} × {output.height}
                          </span>
                        )}
                        <span>·</span>
                        <span className="font-mono">{formatImageToolBytes(output.blob.size)}</span>
                        {savedPercent !== null && (
                          <span className="rounded-full bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            {t("local.savedSmaller", { percent: savedPercent })}
                          </span>
                        )}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      onClick={() => downloadBlob(output.blob, output.fileName)}
                    >
                      <DownloadSimple size={14} />
                      {t("local.download")}
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      );
    }

    if (inputs.length > 0) {
      return (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
              {t("local.filesSelected", { count: inputs.length })}
            </span>
            <span className="font-mono text-xs text-muted-foreground">
              {formatImageToolBytes(totalInputBytes)}
            </span>
          </div>

          <div className={cn("grid gap-2.5", inputs.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
            {inputs.slice(0, 6).map((input) => (
              <div
                key={input.id}
                className="overflow-hidden rounded-xl border border-border/70 bg-muted/30"
              >
                <div
                  className={cn(
                    "flex items-center justify-center bg-muted/40 p-2",
                    inputs.length === 1 ? "aspect-[4/3]" : "aspect-square",
                  )}
                >
                  <CdnImage
                    src={input.objectUrl}
                    alt={input.file.name}
                    className="max-h-full max-w-full rounded-md object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-border/60 bg-card/70 px-2.5 py-1.5 text-[11px]">
                  <span className="truncate font-medium text-foreground">{input.file.name}</span>
                  <span className="shrink-0 font-mono text-muted-foreground">
                    {input.width}×{input.height}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    const previewImageSrc = tool?.proofSrc ?? tool?.sampleSrc ?? "/home-proof/watch.webp";
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-foreground">
            <Sparkle size={11} weight="fill" className="text-emerald-500" aria-hidden={true} />
            {guide.badge}
          </span>
        </div>

        <div className="overflow-hidden rounded-xl border border-border/75 bg-muted/30">
          {tool?.proofSrc ? (
            <div className="relative aspect-[4/3] w-full bg-muted/40">
              <CdnImage
                src={tool.proofSrc}
                alt={guide.headline}
                loading="eager"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="grid aspect-[4/3] grid-cols-[1fr_auto_1fr] items-center gap-3 p-4 sm:p-5">
              <div className="flex h-full flex-col justify-between gap-2 rounded-xl border border-border/70 bg-card/90 p-2.5 shadow-2xs">
                <div className="relative min-h-0 flex-1 overflow-hidden rounded-lg bg-muted">
                  <CdnImage
                    src={previewImageSrc}
                    alt=""
                    loading="eager"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </div>
                <span className="truncate rounded-md bg-muted px-2 py-1 text-center font-mono text-[10.5px] font-medium text-muted-foreground">
                  {guide.beforeTag}
                </span>
              </div>

              <span
                aria-hidden={true}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-2xs"
              >
                <ArrowRight size={14} weight="bold" />
              </span>

              <div className="flex h-full flex-col justify-between gap-2 rounded-xl border border-emerald-500/40 bg-card p-2.5 shadow-xs">
                <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg bg-muted/50 p-2">
                  <CdnImage
                    src={previewImageSrc}
                    alt=""
                    loading="eager"
                    decoding="async"
                    className={cn(
                      "rounded-md object-cover shadow-2xs",
                      slug === "image-resizer" ? "h-[78%] w-[78%]" : "h-full w-full",
                    )}
                  />
                </div>
                <span className="truncate rounded-md bg-emerald-500/12 px-2 py-1 text-center font-mono text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {guide.afterTag}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/25 px-3.5 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-foreground">{guide.headline}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{guide.summary}</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={loadingSample}
            onClick={() => void handleTrySample()}
            className="shrink-0"
          >
            {loadingSample ? t("stage.loadingSample") : t("stage.trySample")}
          </Button>
        </div>

        <ol className="grid grid-cols-3 gap-2">
          {guide.steps.map((step, index) => (
            <li
              key={step}
              className="rounded-lg border border-border/60 bg-card/50 px-2.5 py-2 text-[11px] leading-snug text-muted-foreground"
            >
              <span className="mr-1 font-mono font-semibold text-foreground">{index + 1}.</span>
              {step}
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const formatOptions = slug === "image-compressor" ? COMPRESS_FORMATS : FORMAT_OPTIONS;
  const showQuality = slug === "image-compressor" || outputFormat !== "image/png";

  return (
    <div
      data-home-local-tool-studio={slug}
      className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(310px,0.9fr)] lg:items-start"
    >
      <div className="min-w-0">{renderVisualStage()}</div>

      <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border/70 bg-card/50 p-4">
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">{t("stage.stepUpload")}</span>
            {inputs.length > 0 && (
              <button
                type="button"
                onClick={handleReset}
                className="text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {t("local.reset")}
              </button>
            )}
          </div>

          <label
            onDragEnter={() => setIsDragging(true)}
            onDragLeave={() => setIsDragging(false)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background/60 px-4 py-4 text-center transition-colors hover:border-foreground/35 hover:bg-muted/35",
              isDragging && "border-primary bg-primary/5",
              isProcessing && "cursor-not-allowed opacity-60",
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              disabled={isProcessing}
              className="sr-only"
              onChange={(event) => {
                void handleFiles(event.currentTarget.files);
                event.currentTarget.value = "";
              }}
            />
            <UploadSimple size={18} className="text-muted-foreground" />
            <p className="mt-2 text-xs font-medium text-foreground">
              {inputs.length > 0
                ? t("local.filesSelected", { count: inputs.length })
                : t("local.uploadMultiTitle")}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {inputs.length > 0 ? t("local.addMore") : t("local.uploadMultiHint")}
            </p>
          </label>
        </div>

        <fieldset
          disabled={isProcessing}
          className="grid min-w-0 gap-3.5 border-t border-border/60 pt-3.5"
        >
          <span className="text-xs font-semibold text-foreground">{t("stage.stepOptions")}</span>

          {slug === "image-resizer" && (
            <>
              <div className="grid gap-1.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  {t("local.resizePresetsLabel")}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {RESIZE_PRESETS.map((preset) => {
                    const active =
                      resizeWidth === preset.width &&
                      resizeHeight === preset.height &&
                      resizeScale === preset.scale;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setResizeWidth(preset.width);
                          setResizeHeight(preset.height);
                          setResizeScale(preset.scale);
                          replaceOutputs([]);
                        }}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                          active
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border/80 bg-muted/40 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="grid gap-1 text-xs">
                  <label htmlFor="local-resize-width" className="text-muted-foreground">
                    {t("local.widthLabel")}
                  </label>
                  <Input
                    id="local-resize-width"
                    type="number"
                    min={1}
                    placeholder={t("local.autoPlaceholder")}
                    value={resizeWidth}
                    onChange={(event) => {
                      setResizeWidth(event.target.value);
                      replaceOutputs([]);
                    }}
                  />
                </div>
                <div className="grid gap-1 text-xs">
                  <label htmlFor="local-resize-height" className="text-muted-foreground">
                    {t("local.heightLabel")}
                  </label>
                  <Input
                    id="local-resize-height"
                    type="number"
                    min={1}
                    placeholder={t("local.autoPlaceholder")}
                    value={resizeHeight}
                    onChange={(event) => {
                      setResizeHeight(event.target.value);
                      replaceOutputs([]);
                    }}
                  />
                </div>
              </div>

              <div className="grid gap-1 text-xs">
                <label htmlFor="local-resize-scale" className="text-muted-foreground">
                  {t("local.scaleLabel")}
                </label>
                <Input
                  id="local-resize-scale"
                  type="number"
                  min={1}
                  max={400}
                  value={resizeScale}
                  onChange={(event) => {
                    setResizeScale(event.target.value);
                    replaceOutputs([]);
                  }}
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={keepAspectRatio}
                  onChange={(event) => {
                    setKeepAspectRatio(event.target.checked);
                    replaceOutputs([]);
                  }}
                  className="h-4 w-4 accent-primary"
                />
                <span>{t("local.keepAspect")}</span>
              </label>
            </>
          )}

          {slug === "batch-image-cropper" && (
            <>
              <div className="grid gap-1.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  {t("local.cropRatioLabel")}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CROP_RATIOS.map((ratio) => {
                    const active = aspectRatio === ratio;
                    return (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => {
                          setAspectRatio(ratio);
                          replaceOutputs([]);
                        }}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                          active
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border/80 bg-muted/40 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {t(`local.cropRatios.${ratio}`)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-1.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  {t("local.cropPositionLabel")}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CROP_POSITIONS.map((pos) => {
                    const active = cropPosition === pos;
                    return (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => {
                          setCropPosition(pos);
                          replaceOutputs([]);
                        }}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                          active
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border/80 bg-muted/40 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {t(`local.cropPositions.${pos}`)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <div className="grid gap-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              {t("local.formatLabel")}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {formatOptions.map((fmt) => {
                const active = outputFormat === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      setOutputFormat(fmt);
                      replaceOutputs([]);
                    }}
                    className={cn(
                      "rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border/80 bg-background/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {BROWSER_IMAGE_FORMAT_LABELS[fmt]}
                  </button>
                );
              })}
            </div>
          </div>

          {showQuality && (
            <label className="grid gap-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  {t("local.qualityLabel", { percent: Math.round(quality * 100) })}
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={0.96}
                step={0.02}
                value={quality}
                onChange={(event) => {
                  setQuality(Number(event.target.value));
                  replaceOutputs([]);
                }}
                className="w-full accent-primary"
              />
            </label>
          )}
        </fieldset>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-xs text-destructive"
          >
            <WarningCircle size={15} className="mt-0.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <Button
            type="button"
            disabled={inputs.length === 0 || isProcessing}
            onClick={() => void processAll()}
            className="flex-1"
          >
            {isProcessing ? t("local.processing") : t(`actions.${slug}`)}
          </Button>
          {inputs.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={isProcessing}
              aria-label={t("local.reset")}
              onClick={handleReset}
            >
              <ArrowCounterClockwise size={15} />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
