import {
  ArrowsClockwiseIcon,
  SlidersHorizontalIcon,
  UploadSimpleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { type DragEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BROWSER_IMAGE_FORMAT_LABELS,
  type BrowserImageFormat,
  type BrowserImageToolPage,
} from "../../data/browser-image-tools";
import {
  type BrowserImageInput,
  type BrowserImageOutput,
  type CropOptions,
  loadBrowserImageFiles,
  revokeBrowserImageInput,
  revokeBrowserImageOutput,
  type SplitOptions,
  type TransformOptions,
} from "../../lib/browser-image-tools";
import { formatImageToolBytes } from "../../lib/image-tools";
import { BrowserImageCropPreviews } from "./BrowserImageCropPreviews";
import { FormatControls, ToolSpecificControls } from "./BrowserImageToolControls";
import { BrowserImageToolOutputGrid } from "./BrowserImageToolOutputGrid";
import { runBrowserImageToolForInput } from "./browser-image-tool-runner";
import { cx, FOCUS_RING, SOFT_BUTTON } from "./image-tools-ui";

interface BrowserImageToolWorkbenchProps {
  page: BrowserImageToolPage;
}

export function BrowserImageToolWorkbench({ page }: BrowserImageToolWorkbenchProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputsRef = useRef<BrowserImageInput[]>([]);
  const outputsRef = useRef<BrowserImageOutput[]>([]);
  const loadIdRef = useRef(0);
  const revisionRef = useRef(0);
  const processingRef = useRef(false);
  const [hydrated, setHydrated] = useState(false);
  const [inputs, setInputs] = useState<BrowserImageInput[]>([]);
  const [outputs, setOutputs] = useState<BrowserImageOutput[]>([]);
  const [outputFormat, setOutputFormat] = useState<BrowserImageFormat>(
    page.fixedOutputFormat ?? page.preferredOutputFormat,
  );
  const [quality, setQuality] = useState(page.kind === "compress" ? 0.72 : 0.9);
  const [aspectRatio, setAspectRatio] = useState("1");
  const [cropPosition, setCropPosition] = useState<CropOptions["position"]>("center");
  const [cropPositions, setCropPositions] = useState<Record<string, CropOptions["position"]>>({});
  const [resizeWidth, setResizeWidth] = useState("");
  const [resizeHeight, setResizeHeight] = useState("");
  const [resizeScale, setResizeScale] = useState("100");
  const [keepAspectRatio, setKeepAspectRatio] = useState(true);
  const [splitMode, setSplitMode] = useState<SplitOptions["mode"]>("height");
  const [splitHeight, setSplitHeight] = useState("1350");
  const [splitRows, setSplitRows] = useState("2");
  const [splitColumns, setSplitColumns] = useState("1");
  const [rotation, setRotation] = useState<TransformOptions["rotation"]>(90);
  const [flipHorizontal, setFlipHorizontal] = useState(false);
  const [flipVertical, setFlipVertical] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => setHydrated(true), []);

  useEffect(
    () => () => {
      loadIdRef.current += 1;
      revisionRef.current += 1;
      for (const input of inputsRef.current) revokeBrowserImageInput(input);
      for (const output of outputsRef.current) revokeBrowserImageOutput(output);
    },
    [],
  );

  const totalInputSize = useMemo(
    () => inputs.reduce((total, input) => total + input.file.size, 0),
    [inputs],
  );

  const acceptsMultiple = page.kind !== "palette" && page.kind !== "favicon";
  const selectedOutputLabel = BROWSER_IMAGE_FORMAT_LABELS[outputFormat];

  const replaceOutputs = useCallback((nextOutputs: BrowserImageOutput[]) => {
    for (const output of outputsRef.current) revokeBrowserImageOutput(output);
    outputsRef.current = nextOutputs;
    setOutputs(nextOutputs);
  }, []);

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      if (!hydrated || !files || files.length === 0 || processingRef.current) return;
      const loadId = ++loadIdRef.current;
      setIsLoading(true);

      try {
        const loadedFiles = await loadBrowserImageFiles(files);
        if (loadId !== loadIdRef.current) {
          for (const input of loadedFiles) revokeBrowserImageInput(input);
          return;
        }
        if (loadedFiles.length === 0) {
          setErrorMessage(
            page.ui?.invalidFile ??
              "Upload PNG, JPG, WebP, or another browser-readable image file.",
          );
          return;
        }

        const nextInputs = acceptsMultiple ? loadedFiles : loadedFiles.slice(0, 1);
        for (const input of loadedFiles.slice(nextInputs.length)) revokeBrowserImageInput(input);
        for (const input of inputsRef.current) revokeBrowserImageInput(input);
        inputsRef.current = nextInputs;
        revisionRef.current += 1;
        setInputs(nextInputs);
        setCropPositions({});
        replaceOutputs([]);
        setErrorMessage("");
      } catch {
        if (loadId !== loadIdRef.current) return;
        setErrorMessage(
          page.ui?.readFailed ?? "Could not read this image. Try another file or a smaller image.",
        );
      } finally {
        if (loadId === loadIdRef.current) setIsLoading(false);
      }
    },
    [acceptsMultiple, hydrated, page.ui, replaceOutputs],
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
    if (processingRef.current) return;
    loadIdRef.current += 1;
    revisionRef.current += 1;
    for (const input of inputsRef.current) revokeBrowserImageInput(input);
    inputsRef.current = [];
    setInputs([]);
    setCropPositions({});
    setIsLoading(false);
    replaceOutputs([]);
    setErrorMessage("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [replaceOutputs]);

  const processImages = useCallback(async () => {
    if (processingRef.current || isLoading) return;
    if (inputs.length === 0) {
      setErrorMessage("Upload at least one image first.");
      return;
    }

    const revision = revisionRef.current;
    processingRef.current = true;
    setIsProcessing(true);
    setErrorMessage("");
    replaceOutputs([]);
    const nextOutputs: BrowserImageOutput[] = [];

    try {
      for (const input of inputs) {
        const createdOutputs = await runBrowserImageToolForInput(input, {
          aspectRatio,
          cropPosition: cropPositions[input.id] ?? cropPosition,
          flipHorizontal,
          flipVertical,
          outputFormat,
          page,
          quality,
          resizeHeight,
          resizeScale,
          resizeWidth,
          rotation,
          splitColumns,
          splitHeight,
          splitMode,
          splitRows,
          keepAspectRatio,
        });
        nextOutputs.push(...createdOutputs);
        if (revision !== revisionRef.current) {
          for (const output of nextOutputs) revokeBrowserImageOutput(output);
          return;
        }
      }
      replaceOutputs(nextOutputs);
    } catch {
      for (const output of nextOutputs) revokeBrowserImageOutput(output);
      if (revision === revisionRef.current) {
        setErrorMessage("Processing failed. Try fewer files, smaller images, or another format.");
      }
    } finally {
      processingRef.current = false;
      setIsProcessing(false);
    }
  }, [
    aspectRatio,
    cropPosition,
    cropPositions,
    flipHorizontal,
    flipVertical,
    inputs,
    isLoading,
    keepAspectRatio,
    outputFormat,
    page,
    quality,
    replaceOutputs,
    resizeHeight,
    resizeScale,
    resizeWidth,
    rotation,
    splitColumns,
    splitHeight,
    splitMode,
    splitRows,
  ]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Changes to any input or processing setting invalidate exports.
  useEffect(() => {
    revisionRef.current += 1;
    replaceOutputs([]);
  }, [
    aspectRatio,
    cropPosition,
    cropPositions,
    flipHorizontal,
    flipVertical,
    inputs,
    keepAspectRatio,
    outputFormat,
    page.id,
    page.kind,
    page.fixedOutputFormat,
    quality,
    replaceOutputs,
    resizeHeight,
    resizeScale,
    resizeWidth,
    rotation,
    splitColumns,
    splitHeight,
    splitMode,
    splitRows,
  ]);

  const setImageCropPosition = useCallback((id: string, position: string) => {
    if (processingRef.current) return;
    setCropPositions((current) => {
      const next = { ...current };
      if (position === "batch") delete next[id];
      else next[id] = position as CropOptions["position"];
      return next;
    });
  }, []);

  const downloadAll = useCallback(() => {
    for (const output of outputs) {
      const link = document.createElement("a");
      const url = output.url ?? URL.createObjectURL(output.blob);
      link.href = url;
      link.download = output.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (!output.url) URL.revokeObjectURL(url);
    }
  }, [outputs]);

  return (
    <section
      className="grid gap-5"
      data-hydrated={hydrated ? "true" : "false"}
      data-testid="browser-image-tool-workbench"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(16rem,0.72fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <label
            className={cx(
              "flex min-h-64 cursor-pointer flex-col items-center justify-center rounded-2xl border border-border border-dashed bg-background/35 p-6 text-center transition duration-200 hover:-translate-y-0.5 hover:border-foreground/35 hover:bg-muted/35",
              isDragging && "border-foreground/50 bg-muted/55",
              (!hydrated || isProcessing) && "cursor-not-allowed opacity-60",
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
              disabled={!hydrated || isProcessing}
              multiple={acceptsMultiple}
              onChange={(event) => void handleFiles(event.target.files)}
              type="file"
            />
            {inputs.length > 0 ? (
              <SelectedFilesSummary
                inputs={inputs}
                showImages={page.kind !== "crop"}
                totalInputSize={totalInputSize}
              />
            ) : (
              <div className="flex max-w-sm flex-col items-center">
                <span className="grid h-12 w-12 place-items-center rounded-2xl border border-border bg-background">
                  <UploadSimpleIcon className="h-5 w-5 text-muted-foreground" />
                </span>
                <p className="mt-4 text-sm font-medium text-foreground">
                  {page.ui?.dropTitle ?? "Drop image files here"}
                </p>
                <p className="mt-2 text-muted-foreground text-xs leading-5">{page.inputHint}</p>
              </div>
            )}
          </label>

          <div className="border-border border-y py-4">
            <div className="mb-4 flex items-center gap-2 border-border border-b pb-4">
              <SlidersHorizontalIcon className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">
                {page.ui?.settings ?? "Settings"}
              </p>
            </div>
            <fieldset className="grid min-w-0 gap-4" disabled={isProcessing}>
              <ToolSpecificControls
                aspectRatio={aspectRatio}
                cropPosition={cropPosition}
                flipHorizontal={flipHorizontal}
                flipVertical={flipVertical}
                keepAspectRatio={keepAspectRatio}
                page={page}
                resizeHeight={resizeHeight}
                resizeScale={resizeScale}
                resizeWidth={resizeWidth}
                rotation={rotation}
                setAspectRatio={setAspectRatio}
                setCropPosition={setCropPosition}
                setFlipHorizontal={setFlipHorizontal}
                setFlipVertical={setFlipVertical}
                setKeepAspectRatio={setKeepAspectRatio}
                setResizeHeight={setResizeHeight}
                setResizeScale={setResizeScale}
                setResizeWidth={setResizeWidth}
                setRotation={setRotation}
                setSplitColumns={setSplitColumns}
                setSplitHeight={setSplitHeight}
                setSplitMode={setSplitMode}
                setSplitRows={setSplitRows}
                splitColumns={splitColumns}
                splitHeight={splitHeight}
                splitMode={splitMode}
                splitRows={splitRows}
              />

              {page.kind !== "favicon" && page.kind !== "palette" ? (
                <FormatControls
                  fixedOutputFormat={page.fixedOutputFormat}
                  outputFormat={outputFormat}
                  outputFormatLabel={page.ui?.outputFormat}
                  quality={quality}
                  qualityLabel={page.ui?.quality(Math.round(quality * 100))}
                  setOutputFormat={setOutputFormat}
                  setQuality={setQuality}
                  showQuality={page.kind === "compress" || outputFormat !== "image/png"}
                />
              ) : null}

              {inputs.length > 0 ? (
                <div className="rounded-xl border border-border bg-background/60 px-3 py-2 text-muted-foreground text-xs">
                  {inputs.length} file{inputs.length === 1 ? "" : "s"} ready
                  {page.kind !== "palette" ? ` · output ${selectedOutputLabel}` : ""}
                </div>
              ) : null}

              {errorMessage ? (
                <div
                  className="flex gap-2 rounded-xl border border-destructive/35 bg-destructive/8 px-3 py-2 text-foreground text-sm"
                  role="alert"
                >
                  <WarningCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                  <span>{errorMessage}</span>
                </div>
              ) : null}

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  className={`${FOCUS_RING} ${SOFT_BUTTON} inline-flex h-11 flex-1 items-center justify-center rounded-full bg-primary px-5 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-45`}
                  disabled={inputs.length === 0 || isProcessing || isLoading}
                  onClick={() => void processImages()}
                  type="button"
                >
                  {isProcessing ? (page.ui?.processing ?? "Processing...") : page.primaryAction}
                </button>
                <button
                  className={`${FOCUS_RING} ${SOFT_BUTTON} inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-background/60 px-5 font-semibold text-sm hover:bg-muted/55`}
                  disabled={isProcessing}
                  onClick={handleReset}
                  type="button"
                >
                  <ArrowsClockwiseIcon className="h-4 w-4" />
                  {page.ui?.reset ?? "Reset"}
                </button>
              </div>
            </fieldset>
          </div>
        </div>

        <div className="min-w-0 space-y-5">
          {page.kind === "crop" && page.ui?.crop && inputs.length > 0 ? (
            <BrowserImageCropPreviews
              aspectRatio={aspectRatio}
              defaultPosition={cropPosition}
              disabled={isProcessing}
              inputs={inputs}
              labels={page.ui.crop}
              onPositionChange={setImageCropPosition}
              positions={cropPositions}
            />
          ) : null}
          <BrowserImageToolOutputGrid
            labels={
              page.ui
                ? {
                    downloadable: page.ui.downloadable,
                    downloadAll: page.ui.downloadAll,
                    editInCanvas: page.ui.editInCanvas,
                    noOutputBody: page.ui.noOutputBody,
                    noOutputTitle: page.ui.noOutputTitle,
                    outputTitle: page.ui.outputTitle,
                  }
                : undefined
            }
            onDownloadAll={downloadAll}
            outputs={outputs}
          />
        </div>
      </div>
    </section>
  );
}

function SelectedFilesSummary({
  inputs,
  showImages,
  totalInputSize,
}: {
  inputs: BrowserImageInput[];
  showImages: boolean;
  totalInputSize: number;
}) {
  const firstInput = inputs[0];
  return (
    <div className="w-full space-y-4">
      {showImages ? (
        <div className="mx-auto grid max-h-72 grid-cols-2 gap-2 overflow-hidden rounded-xl border border-border bg-background p-2">
          {inputs.slice(0, 4).map((input) => (
            <img
              alt={`${input.file.name} preview`}
              className="h-28 w-full rounded-lg object-contain"
              key={input.id}
              src={input.objectUrl}
            />
          ))}
        </div>
      ) : (
        <UploadSimpleIcon className="mx-auto h-8 w-8 text-muted-foreground" />
      )}
      <div>
        <p className="truncate text-sm font-medium text-foreground">
          {inputs.length === 1 ? firstInput.file.name : `${inputs.length} images selected`}
        </p>
        <p className="mt-1 text-muted-foreground text-xs">
          {firstInput.width} x {firstInput.height}
          {inputs.length > 1 ? " first image" : ""} · {formatImageToolBytes(totalInputSize)}
        </p>
      </div>
    </div>
  );
}
