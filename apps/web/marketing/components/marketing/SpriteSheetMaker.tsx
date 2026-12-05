import {
  ArrowDownIcon,
  ArrowsClockwiseIcon,
  ArrowUpIcon,
  PlayIcon,
  UploadSimpleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { type DragEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { MarketingSelect, type MarketingSelectOption } from "@/components/ui/marketing-select";
import type { BrowserImageToolPage } from "../../data/browser-image-tools";
import { spriteSheetExample } from "../../data/sprite-sheet-example";
import {
  type BrowserImageInput,
  type BrowserImageOutput,
  createSpriteSheet,
  loadBrowserImageFiles,
  revokeBrowserImageInput,
  revokeBrowserImageOutput,
  type SpriteSheetOptions,
} from "../../lib/browser-image-tools";
import { formatImageToolBytes } from "../../lib/image-tools";
import { marketingAssetUrl } from "../../lib/marketing-assets";
import { BrowserImageToolOutputGrid } from "./BrowserImageToolOutputGrid";
import { cx, FOCUS_RING, SOFT_BUTTON } from "./image-tools-ui";
import { SpriteSheetImportGuide } from "./SpriteSheetExample";

const SUPPORTED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export function SpriteSheetMaker({ page }: { page: BrowserImageToolPage }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputsRef = useRef<BrowserImageInput[]>([]);
  const outputsRef = useRef<BrowserImageOutput[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [inputs, setInputs] = useState<BrowserImageInput[]>([]);
  const [outputs, setOutputs] = useState<BrowserImageOutput[]>([]);
  const [layout, setLayout] = useState<SpriteSheetOptions["layout"]>("grid");
  const [columns, setColumns] = useState(4);
  const [padding, setPadding] = useState(2);
  const [fps, setFps] = useState(8);
  const [frameIndex, setFrameIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  inputsRef.current = inputs;
  outputsRef.current = outputs;

  useEffect(() => setHydrated(true), []);

  useEffect(
    () => () => {
      for (const input of inputsRef.current) revokeBrowserImageInput(input);
      for (const output of outputsRef.current) revokeBrowserImageOutput(output);
    },
    [],
  );

  useEffect(() => {
    if (inputs.length < 2 || !isPlaying) return;
    const interval = window.setInterval(
      () => setFrameIndex((current) => (current + 1) % inputs.length),
      1000 / Math.max(1, Math.min(30, fps)),
    );
    return () => window.clearInterval(interval);
  }, [fps, inputs.length, isPlaying]);

  const totalInputSize = useMemo(
    () => inputs.reduce((total, input) => total + input.file.size, 0),
    [inputs],
  );
  const previewFrame = inputs[frameIndex % Math.max(1, inputs.length)];

  const replaceOutputs = useCallback((nextOutputs: BrowserImageOutput[]) => {
    setOutputs((current) => {
      for (const output of current) revokeBrowserImageOutput(output);
      return nextOutputs;
    });
  }, []);

  const handleFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      const supportedFiles = files.filter((file) => SUPPORTED_TYPES.has(file.type));
      if (supportedFiles.length === 0) {
        setErrorMessage("Choose PNG, JPG, or WebP frame images.");
        return;
      }

      try {
        const loadedFiles = await loadBrowserImageFiles(supportedFiles);
        setInputs((current) => {
          for (const input of current) revokeBrowserImageInput(input);
          return loadedFiles;
        });
        replaceOutputs([]);
        setFrameIndex(0);
        setIsPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
        setColumns(Math.min(4, loadedFiles.length));
        setErrorMessage(loadedFiles.length < files.length ? "Unsupported files were skipped." : "");
      } catch {
        setErrorMessage("Could not read these frames. Try smaller PNG, JPG, or WebP images.");
      }
    },
    [replaceOutputs],
  );

  const loadExampleFrames = useCallback(async () => {
    setIsProcessing(true);
    try {
      const files = await Promise.all(
        spriteSheetExample.frames.map(async (src, index) => {
          const response = await fetch(marketingAssetUrl(src));
          if (!response.ok) throw new Error("EXAMPLE_LOAD_FAILED");
          return new File(
            [await response.blob()],
            `robot-walk-${String(index + 1).padStart(2, "0")}.webp`,
            {
              type: "image/webp",
            },
          );
        }),
      );
      await handleFiles(files);
      setLayout("grid");
      setColumns(spriteSheetExample.columns);
      setPadding(spriteSheetExample.padding);
      setFps(spriteSheetExample.fps);
    } catch {
      setErrorMessage("Could not load the example frames. Upload your own images instead.");
    } finally {
      setIsProcessing(false);
    }
  }, [handleFiles]);

  const handleDrop = useCallback(
    (event: DragEvent<HTMLLabelElement>) => {
      event.preventDefault();
      setIsDragging(false);
      void handleFiles(Array.from(event.dataTransfer.files));
    },
    [handleFiles],
  );

  const moveFrame = useCallback(
    (index: number, direction: -1 | 1) => {
      setInputs((current) => {
        const target = index + direction;
        if (target < 0 || target >= current.length) return current;
        const next = [...current];
        [next[index], next[target]] = [next[target], next[index]];
        return next;
      });
      replaceOutputs([]);
    },
    [replaceOutputs],
  );

  const reset = useCallback(() => {
    setInputs((current) => {
      for (const input of current) revokeBrowserImageInput(input);
      return [];
    });
    replaceOutputs([]);
    setErrorMessage("");
    setFrameIndex(0);
    setIsPlaying(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [replaceOutputs]);

  const build = useCallback(async () => {
    if (inputs.length < 2) {
      setErrorMessage("Choose at least two frames before building a sprite sheet.");
      return;
    }

    setIsProcessing(true);
    setErrorMessage("");
    try {
      replaceOutputs(
        await createSpriteSheet(inputs, {
          columns,
          layout,
          padding,
        }),
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error && error.message === "SPRITE_SHEET_TOO_LARGE"
          ? "The finished sheet is too large. Use fewer or smaller frames."
          : "Could not build this sprite sheet. Try fewer or smaller frames.",
      );
    } finally {
      setIsProcessing(false);
    }
  }, [columns, inputs, layout, padding, replaceOutputs]);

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
      className="public-tool-workbench"
      data-hydrated={hydrated ? "true" : "false"}
      data-testid="sprite-sheet-maker"
    >
      <div className="public-tool-grid">
        <div className="space-y-5">
          <label
            className={cx(
              "flex min-h-56 cursor-pointer flex-col items-center justify-center rounded-2xl border border-border border-dashed bg-background/35 p-6 text-center transition duration-200 hover:-translate-y-0.5 hover:border-foreground/35 hover:bg-muted/35",
              isDragging && "border-foreground/50 bg-muted/55",
            )}
            onDragEnter={() => setIsDragging(true)}
            onDragLeave={() => setIsDragging(false)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
          >
            <input
              ref={fileInputRef}
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              multiple
              onChange={(event) => void handleFiles(Array.from(event.target.files ?? []))}
              type="file"
            />
            <span className="grid h-12 w-12 place-items-center rounded-2xl border border-border bg-background">
              <UploadSimpleIcon className="h-5 w-5 text-muted-foreground" />
            </span>
            <p className="mt-4 text-sm font-medium text-foreground">
              {inputs.length > 0
                ? `${inputs.length} frames selected`
                : "Drop animation frames here"}
            </p>
            <p className="mt-2 max-w-sm text-muted-foreground text-xs leading-5">
              {inputs.length > 0
                ? `${formatImageToolBytes(totalInputSize)} · PNG, JPG, or WebP · processed locally`
                : page.inputHint}
            </p>
          </label>

          {inputs.length === 0 ? (
            <button
              className={`${FOCUS_RING} ${SOFT_BUTTON} inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-border bg-background/60 px-5 font-semibold text-sm hover:bg-muted/55 disabled:opacity-45`}
              disabled={isProcessing}
              onClick={() => void loadExampleFrames()}
              type="button"
            >
              <PlayIcon className="h-4 w-4" />
              {isProcessing ? spriteSheetExample.loadingLabel : spriteSheetExample.tryLabel}
            </button>
          ) : null}

          {inputs.length > 0 ? (
            <ol className="max-h-72 divide-y divide-border overflow-y-auto border-border border-y">
              {inputs.map((input, index) => (
                <li className="flex items-center gap-3 py-2" key={input.id}>
                  <span className="w-6 shrink-0 text-center text-muted-foreground text-xs">
                    {index + 1}
                  </span>
                  <img
                    alt=""
                    className="h-11 w-11 rounded-lg bg-muted object-contain [image-rendering:pixelated]"
                    src={input.objectUrl}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-foreground text-xs">{input.file.name}</p>
                    <p className="mt-0.5 text-muted-foreground text-[0.68rem]">
                      {input.width} × {input.height}
                    </p>
                  </div>
                  <button
                    aria-label={`Move ${input.file.name} up`}
                    className={`${FOCUS_RING} grid h-8 w-8 place-items-center rounded-full border border-border disabled:opacity-30`}
                    disabled={index === 0}
                    onClick={() => moveFrame(index, -1)}
                    type="button"
                  >
                    <ArrowUpIcon className="h-3.5 w-3.5" />
                  </button>
                  <button
                    aria-label={`Move ${input.file.name} down`}
                    className={`${FOCUS_RING} grid h-8 w-8 place-items-center rounded-full border border-border disabled:opacity-30`}
                    disabled={index === inputs.length - 1}
                    onClick={() => moveFrame(index, 1)}
                    type="button"
                  >
                    <ArrowDownIcon className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ol>
          ) : null}

          <div className="grid gap-4 border-border border-y py-4">
            <SelectField
              label="Layout"
              onChange={(value) => setLayout(value as SpriteSheetOptions["layout"])}
              options={[
                { label: "Grid", value: "grid" },
                { label: "Horizontal strip", value: "horizontal" },
                { label: "Vertical strip", value: "vertical" },
              ]}
              value={layout}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <NumberField
                disabled={layout !== "grid"}
                label="Columns"
                max={Math.max(4, inputs.length)}
                min={1}
                onChange={setColumns}
                value={columns}
              />
              <NumberField
                label="Padding"
                max={256}
                min={0}
                onChange={setPadding}
                value={padding}
              />
            </div>
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-foreground">Preview speed · {fps} FPS</span>
              <input
                className="accent-primary"
                max="30"
                min="1"
                onChange={(event) => setFps(Number(event.currentTarget.value))}
                type="range"
                value={fps}
              />
            </label>

            {errorMessage ? (
              <div className="flex gap-2 rounded-xl border border-red-400/35 bg-red-400/8 px-3 py-2 text-red-200 text-sm">
                <WarningCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                className={`${FOCUS_RING} ${SOFT_BUTTON} inline-flex h-11 flex-1 items-center justify-center rounded-full bg-primary px-5 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-45`}
                disabled={inputs.length < 2 || isProcessing}
                onClick={() => void build()}
                type="button"
              >
                {isProcessing ? "Building..." : page.primaryAction}
              </button>
              <button
                className={`${FOCUS_RING} ${SOFT_BUTTON} inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-background/60 px-5 font-semibold text-sm hover:bg-muted/55`}
                onClick={reset}
                type="button"
              >
                <ArrowsClockwiseIcon className="h-4 w-4" />
                Reset
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-5">
          <div className="border-border border-y py-4">
            <div className="flex items-center justify-between border-border border-b pb-4">
              <div>
                <p className="text-sm font-medium text-foreground">Animation preview</p>
                <p className="mt-1 text-muted-foreground text-xs">
                  Frame {inputs.length > 0 ? frameIndex + 1 : 0} of {inputs.length}
                </p>
              </div>
              <button
                className={`${FOCUS_RING} min-h-9 rounded-full border border-border px-3 text-xs disabled:opacity-45`}
                disabled={inputs.length < 2}
                onClick={() => setIsPlaying((value) => !value)}
                type="button"
              >
                {isPlaying ? spriteSheetExample.pausePreview : spriteSheetExample.playPreview}
              </button>
            </div>
            <div className="public-tool-preview mt-4 flex items-center justify-center rounded-xl border border-border bg-muted/35 p-6">
              {previewFrame ? (
                <img
                  alt={`Animation frame ${frameIndex + 1}`}
                  className="public-tool-media [image-rendering:pixelated]"
                  src={previewFrame.objectUrl}
                />
              ) : (
                <p className="max-w-sm text-center text-muted-foreground text-sm leading-6">
                  Upload ordered frames to preview the loop before packing the atlas.
                </p>
              )}
            </div>
          </div>

          <BrowserImageToolOutputGrid onDownloadAll={downloadAll} outputs={outputs} />
        </div>
      </div>
      <SpriteSheetImportGuide />
    </section>
  );
}

function NumberField({
  disabled,
  label,
  max,
  min,
  onChange,
  value,
}: {
  disabled?: boolean;
  label: string;
  max: number;
  min: number;
  onChange: (value: number) => void;
  value: number;
}) {
  return (
    <label className="grid min-w-0 gap-2 text-sm">
      <span className="font-medium text-foreground">{label}</span>
      <input
        className={`${FOCUS_RING} h-11 min-w-0 w-full rounded-xl border border-input bg-background px-4 text-sm disabled:opacity-45`}
        disabled={disabled}
        max={max}
        min={min}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        type="number"
        value={value}
      />
    </label>
  );
}

function SelectField({
  label,
  onChange,
  options,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  options: readonly MarketingSelectOption[];
  value: string;
}) {
  const fieldId = useId();
  return (
    <label className="grid min-w-0 gap-2 text-sm" htmlFor={fieldId}>
      <span className="font-medium text-foreground">{label}</span>
      <MarketingSelect id={fieldId} onValueChange={onChange} options={options} value={value} />
    </label>
  );
}
