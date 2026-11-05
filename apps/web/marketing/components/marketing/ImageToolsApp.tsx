import {
  ArrowClockwiseIcon,
  ScissorsIcon,
  TrashIcon,
  UploadSimpleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { type DragEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { imageToolsCopy } from "../../data/locales/image-tools";
import { DEFAULT_LOCALE, type MarketingLocale } from "../../lib/i18n";
import {
  buildImageToolFileName,
  calculateEqualCutYs,
  calculateSlices,
  downloadBlob,
  formatImageToolBytes,
  getHeightPresets,
  getImageFormatExtension,
  IMAGE_FORMAT_OPTIONS,
  type ImageFormatMime,
  type ImageToolOutput,
  type LoadedImageFile,
  loadImageFile,
  renderImageBlob,
} from "../../lib/image-tools";
import { ImageToolsOutputPanel } from "./ImageToolsOutputPanel";
import { ImageToolsPreviewPanel } from "./ImageToolsPreviewPanel";
import type { ImageToolMode } from "./image-tools-types";
import { cx, FOCUS_RING, SOFT_BUTTON } from "./image-tools-ui";

const DEFAULT_FORMAT: ImageFormatMime = "image/png";
const EXPORT_QUALITY = 0.92;

type Props = {
  locale?: MarketingLocale;
};

export function ImageToolsApp({ locale = DEFAULT_LOCALE }: Props) {
  const copy = imageToolsCopy[locale];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewFrameRef = useRef<HTMLDivElement>(null);
  const [hydrated, setHydrated] = useState(false);
  const [mode, setMode] = useState<ImageToolMode>("slice");
  const [loadedFile, setLoadedFile] = useState<LoadedImageFile | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileSize, setFileSize] = useState(0);
  const [targetHeight, setTargetHeight] = useState("1350");
  const [cutYs, setCutYs] = useState<number[]>([]);
  const [outputFormat, setOutputFormat] = useState<ImageFormatMime>(DEFAULT_FORMAT);
  const [outputs, setOutputs] = useState<ImageToolOutput[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    return () => {
      if (loadedFile) {
        URL.revokeObjectURL(loadedFile.objectUrl);
      }
    };
  }, [loadedFile]);

  useEffect(() => {
    return () => {
      for (const output of outputs) {
        URL.revokeObjectURL(output.url);
      }
    };
  }, [outputs]);

  const heightPresets = useMemo(
    () => getHeightPresets(loadedFile?.width ?? Number(targetHeight)),
    [loadedFile?.width, targetHeight],
  );
  const selectedFormatLabel =
    IMAGE_FORMAT_OPTIONS.find((item) => item.mimeType === outputFormat)?.label ?? "PNG";
  const presetLabels: Record<string, string> =
    locale === "zh-CN"
      ? {
          portrait: "竖版",
          post: "长帖",
          square: "方形",
          story: "故事",
        }
      : {};

  const updateTargetHeight = useCallback(
    (height: string, imageFile = loadedFile) => {
      setTargetHeight(height);
      const numericHeight = Number(height);
      if (!imageFile || !Number.isFinite(numericHeight) || numericHeight <= 0) {
        return;
      }

      setCutYs(
        calculateEqualCutYs({
          sourceHeight: imageFile.height,
          targetHeight: numericHeight,
        }),
      );
    },
    [loadedFile],
  );

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      const file = files?.[0];
      if (!file) {
        return;
      }

      if (!file.type.startsWith("image/")) {
        setErrorMessage(copy.errors.invalidFile);
        return;
      }

      try {
        const imageFile = await loadImageFile(file);
        setErrorMessage("");
        setOutputs([]);
        setCutYs([]);
        setLoadedFile(imageFile);
        setFileName(file.name);
        setFileSize(file.size);
        setTargetHeight(String(imageFile.height));

        const supportedFormat = IMAGE_FORMAT_OPTIONS.find((item) => item.mimeType === file.type);
        setOutputFormat(supportedFormat?.mimeType ?? DEFAULT_FORMAT);
      } catch {
        setErrorMessage(copy.errors.readFailed);
      }
    },
    [copy.errors.invalidFile, copy.errors.readFailed],
  );

  const handleDrop = useCallback(
    (event: DragEvent<HTMLLabelElement>) => {
      event.preventDefault();
      setIsDragging(false);
      void handleFiles(event.dataTransfer.files);
    },
    [handleFiles],
  );

  const handleReset = useCallback(() => {
    setLoadedFile(null);
    setFileName("");
    setFileSize(0);
    setTargetHeight("1350");
    setCutYs([]);
    setOutputFormat(DEFAULT_FORMAT);
    setOutputs([]);
    setErrorMessage("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, []);

  const addCutFromPointer = useCallback(
    (clientY: number) => {
      if (!loadedFile || !previewFrameRef.current) {
        return;
      }

      const rect = previewFrameRef.current.getBoundingClientRect();
      if (rect.height <= 0) {
        return;
      }

      const y = Math.round(((clientY - rect.top) / rect.height) * loadedFile.height);
      if (y <= 0 || y >= loadedFile.height) {
        return;
      }

      setCutYs((current) => Array.from(new Set([...current, y])).sort((a, b) => a - b));
    },
    [loadedFile],
  );

  const handleProcess = useCallback(async () => {
    if (!loadedFile) {
      setErrorMessage(copy.errors.missingImage);
      return;
    }

    const nextOutputs: ImageToolOutput[] = [];
    setIsProcessing(true);
    setErrorMessage("");

    try {
      if (mode === "slice") {
        const slices = calculateSlices({
          sourceWidth: loadedFile.width,
          sourceHeight: loadedFile.height,
          cutYs,
        });

        for (const slice of slices) {
          const blob = await renderImageBlob({
            image: loadedFile.image,
            sourceX: slice.sourceX,
            sourceY: slice.sourceY,
            sourceWidth: slice.sourceWidth,
            sourceHeight: slice.sourceHeight,
            outputWidth: slice.outputWidth,
            outputHeight: slice.outputHeight,
            mimeType: outputFormat,
            quality: EXPORT_QUALITY,
          });
          const index = String(slice.index).padStart(2, "0");
          nextOutputs.push({
            id: `slice-${slice.index}`,
            fileName: buildImageToolFileName(fileName, `part-${index}`, outputFormat),
            blob,
            url: URL.createObjectURL(blob),
            width: slice.outputWidth,
            height: slice.outputHeight,
          });
        }
      } else {
        const blob = await renderImageBlob({
          image: loadedFile.image,
          sourceWidth: loadedFile.width,
          sourceHeight: loadedFile.height,
          outputWidth: loadedFile.width,
          outputHeight: loadedFile.height,
          mimeType: outputFormat,
          quality: EXPORT_QUALITY,
        });
        nextOutputs.push({
          id: "converted",
          fileName: buildImageToolFileName(fileName, "converted", outputFormat),
          blob,
          url: URL.createObjectURL(blob),
          width: loadedFile.width,
          height: loadedFile.height,
        });
      }

      setOutputs(nextOutputs);
    } catch {
      for (const output of nextOutputs) {
        URL.revokeObjectURL(output.url);
      }
      setErrorMessage(copy.errors.processingFailed);
    } finally {
      setIsProcessing(false);
    }
  }, [
    copy.errors.missingImage,
    copy.errors.processingFailed,
    cutYs,
    fileName,
    loadedFile,
    mode,
    outputFormat,
  ]);

  const downloadAll = useCallback(() => {
    if (outputs.length === 0) {
      setErrorMessage(copy.errors.missingOutput);
      return;
    }

    for (const output of outputs) {
      downloadBlob(output.blob, output.fileName);
    }
  }, [copy.errors.missingOutput, outputs]);

  return (
    <section
      className="mx-auto w-full max-w-7xl px-4 pb-20 md:px-6"
      data-hydrated={hydrated ? "true" : "false"}
      data-testid="image-tools-app"
    >
      <div className="public-tool-workbench">
        <div className="public-tool-grid">
          <div className="space-y-5">
            <label
              className={cx(
                "flex min-h-64 cursor-pointer flex-col items-center justify-center rounded-2xl border border-border border-dashed bg-background/35 p-6 text-center transition duration-200 hover:-translate-y-0.5 hover:border-foreground/35 hover:bg-muted/35",
                isDragging && "border-foreground/50 bg-muted/55",
              )}
              onDragEnter={() => setIsDragging(true)}
              onDragLeave={() => setIsDragging(false)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={handleDrop}
            >
              <input
                ref={fileInputRef}
                accept="image/*"
                className="sr-only"
                onChange={(event) => void handleFiles(event.target.files)}
                type="file"
              />
              {loadedFile ? (
                <div className="w-full space-y-4">
                  <div className="public-tool-reference mx-auto max-h-60 overflow-hidden rounded-xl border border-border bg-background">
                    <img
                      alt={copy.preview.convertAlt}
                      className="max-h-60 w-full object-contain"
                      src={loadedFile.objectUrl}
                    />
                  </div>
                  <div>
                    <p className="truncate text-sm font-medium text-foreground">{fileName}</p>
                    <p className="mt-1 text-muted-foreground text-xs">
                      {loadedFile.width} x {loadedFile.height} · {formatImageToolBytes(fileSize)}{" "}
                      {copy.upload.selected}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex max-w-sm flex-col items-center">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl border border-border bg-background">
                    <UploadSimpleIcon className="h-5 w-5 text-muted-foreground" />
                  </span>
                  <p className="mt-4 text-sm font-medium text-foreground">{copy.upload.title}</p>
                  <p className="mt-2 text-muted-foreground text-xs leading-5">{copy.upload.body}</p>
                </div>
              )}
            </label>

            <div className="border-border border-y py-4">
              <div className="grid grid-cols-2 gap-2 rounded-full border border-border bg-background/60 p-1">
                {[
                  { value: "slice", label: copy.mode.slice, icon: ScissorsIcon },
                  { value: "convert", label: copy.mode.convert, icon: ArrowClockwiseIcon },
                ].map((item) => {
                  const Icon = item.icon;
                  const isActive = mode === item.value;
                  return (
                    <button
                      aria-pressed={isActive}
                      className={cx(
                        FOCUS_RING,
                        SOFT_BUTTON,
                        "inline-flex items-center justify-center gap-2 rounded-full px-3 py-2 text-sm",
                        isActive
                          ? "bg-primary font-semibold text-primary-foreground"
                          : "text-muted-foreground hover:bg-muted/55 hover:text-foreground",
                      )}
                      key={item.value}
                      onClick={() => setMode(item.value as ImageToolMode)}
                      type="button"
                    >
                      <Icon className="h-4 w-4" />
                      <span className="hidden sm:inline">{item.label}</span>
                      <span className="sm:hidden">
                        {item.value === "slice" ? copy.mode.sliceShort : copy.mode.convertShort}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 grid gap-4">
                {mode === "slice" ? (
                  <>
                    <label className="grid gap-2 text-sm">
                      <span className="font-medium text-foreground">
                        {copy.controls.partHeight}
                      </span>
                      <input
                        className={`${FOCUS_RING} h-11 rounded-xl border border-input bg-background px-4 text-sm text-foreground`}
                        min="1"
                        onChange={(event) => updateTargetHeight(event.currentTarget.value)}
                        type="number"
                        value={targetHeight}
                      />
                    </label>
                    <div className="grid gap-2 sm:grid-cols-4">
                      {heightPresets.map((preset) => (
                        <button
                          className={cx(
                            FOCUS_RING,
                            SOFT_BUTTON,
                            "rounded-xl border px-3 py-2 text-left",
                            Number(targetHeight) === preset.height
                              ? "border-foreground/35 bg-primary text-primary-foreground"
                              : "border-border bg-background/60 text-foreground hover:bg-muted/55",
                          )}
                          key={preset.id}
                          onClick={() => updateTargetHeight(String(preset.height))}
                          type="button"
                        >
                          <span className="block text-sm font-medium">{preset.ratio}</span>
                          <span className="mt-1 block text-xs opacity-75">
                            {presetLabels[preset.id] ?? preset.label} · {preset.height}
                            {copy.controls.pixels}
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-muted-foreground text-xs leading-5">
                    {copy.slice.convertHint}
                  </p>
                )}

                <label className="grid gap-2 text-sm">
                  <span className="font-medium text-foreground">{copy.controls.outputFormat}</span>
                  <select
                    className={`${FOCUS_RING} h-11 rounded-xl border border-input bg-background px-4 text-sm text-foreground`}
                    onChange={(event) =>
                      setOutputFormat(event.currentTarget.value as ImageFormatMime)
                    }
                    value={outputFormat}
                  >
                    {IMAGE_FORMAT_OPTIONS.map((option) => (
                      <option key={option.mimeType} value={option.mimeType}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>

                {loadedFile ? (
                  <div className="rounded-xl border border-border bg-background/60 px-3 py-2 text-muted-foreground text-xs">
                    {copy.controls.outputHint} {selectedFormatLabel} (.
                    {getImageFormatExtension(outputFormat)}).
                  </div>
                ) : null}

                {errorMessage ? (
                  <div className="flex gap-2 rounded-xl border border-red-400/35 bg-red-400/8 px-3 py-2 text-red-200 text-sm">
                    <WarningCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                ) : null}

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    className={`${FOCUS_RING} ${SOFT_BUTTON} inline-flex h-11 flex-1 items-center justify-center rounded-full bg-primary px-5 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-45`}
                    disabled={!loadedFile || isProcessing}
                    onClick={() => void handleProcess()}
                    type="button"
                  >
                    {isProcessing ? copy.controls.processing : copy.controls.process}
                  </button>
                  <button
                    className={`${FOCUS_RING} ${SOFT_BUTTON} inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-background/60 px-5 font-semibold text-sm hover:bg-muted/55`}
                    onClick={handleReset}
                    type="button"
                  >
                    <TrashIcon className="h-4 w-4" />
                    {copy.controls.reset}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-5">
            <div className="border-border border-y py-4">
              <ImageToolsPreviewPanel
                addCutFromPointer={addCutFromPointer}
                cutYs={cutYs}
                loadedFile={loadedFile}
                mode={mode}
                onClearCuts={() => setCutYs([])}
                onRemoveCut={(index) =>
                  setCutYs((current) => current.filter((_, i) => i !== index))
                }
                previewFrameRef={previewFrameRef}
                ui={copy}
              />
            </div>

            <ImageToolsOutputPanel
              downloadAll={downloadAll}
              mode={mode}
              outputs={outputs}
              ui={copy}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
