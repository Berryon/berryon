import {
  ArrowCounterClockwiseIcon,
  LightningIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import {
  buildEditTextInstructionPrompt,
  type ExtractedTextRegion,
  NANO_BANANA_3_MODEL_ID,
  quoteImageMicroUsd,
  quoteNanoBanana3InpaintMicroUsd,
} from "@repo/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLImageShape, useEditor } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { env } from "@/env";
import { api } from "@/lib/api";
import { useCostLabel } from "@/lib/billing-display";
import { submitGenerationCommand } from "@/lib/generation-command-headers";
import { cn } from "@/lib/utils";
import { type AnnotationScreenBounds, getEditingViewport } from "./annotation-edit-overlay-layout";
import { computeSideCardPosition } from "./floating-action-bar-utils";
import { PendingActionLabel } from "./pending-action-label";
import {
  canUseMaskedTextEdit,
  collectChangedTextBboxes,
  getEffectiveTextEdits,
  mapAssetRectToDisplay,
  renderTextRegionsMaskToPngBlob,
  type StudioImageCrop,
  type StudioTextRow,
} from "./studio-mask-utils";
import { StudioCapabilityNotice } from "./studio-shared-ui";
import { useStudioTaskSubmission } from "./use-studio-task-submission";

interface StudioTextTabProps {
  isActive: boolean;
  projectId: string;
  sourceShape: TLImageShape;
  originalImageUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  crop: StudioImageCrop;
  aspectRatioValid: boolean;
  isDownscaledTo2k: boolean;
  clampedDimensions: { width: number; height: number };
  screenBounds: AnnotationScreenBounds;
  onClose: (options?: { restoreView?: boolean }) => void;
}

const CARD_WIDTH = 320;

function createRow(region?: ExtractedTextRegion | string): StudioTextRow {
  if (typeof region === "string") {
    return { id: crypto.randomUUID(), original: region, value: region };
  }
  if (region) {
    return {
      id: crypto.randomUUID(),
      original: region.text,
      value: region.text,
      bbox: region.bbox,
    };
  }
  return { id: crypto.randomUUID(), original: "", value: "" };
}

export function StudioTextTab({
  isActive,
  projectId,
  sourceShape,
  originalImageUrl,
  naturalWidth,
  naturalHeight,
  crop,
  aspectRatioValid,
  isDownscaledTo2k,
  clampedDimensions,
  screenBounds,
  onClose,
}: StudioTextTabProps) {
  const editor = useEditor();
  const { t, i18n } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const { submitStudioInpaint, submitStudioImage, isSubmitting } = useStudioTaskSubmission(editor);

  const [rows, setRows] = useState<StudioTextRow[] | null>(null);
  const [extractFailed, setExtractFailed] = useState(false);
  const [activeRowId, setActiveRowId] = useState<string | null>(null);
  const fetchedKeyRef = useRef<string | null>(null);
  const focusRowIdRef = useRef<string | null>(null);
  const inputRefs = useRef(new Map<string, HTMLInputElement>());

  const maskErrors = useMemo(
    () => ({
      encodeFailed: t("studio.mask.encodeFailed"),
      contextFailed: t("studio.mask.canvasContextFailed"),
    }),
    [t],
  );

  useEffect(() => {
    if (!isActive) return;
    const fetchKey = `${originalImageUrl}::${i18n.language}`;
    if (fetchedKeyRef.current === fetchKey) return;
    fetchedKeyRef.current = fetchKey;

    let cancelled = false;
    setRows(null);
    setExtractFailed(false);
    void (async () => {
      let seeded: StudioTextRow[] = [];
      let failed = false;
      try {
        const response = await submitGenerationCommand((headers) =>
          api.api["ai-images"]["extract-text"].$post(
            { json: { imageUrl: originalImageUrl, locale: i18n.language } },
            { headers },
          ),
        );
        const json = await response.json();
        if (!json.success) throw new Error("extract-text-failed");
        const regions = Array.isArray(json.data.regions) ? json.data.regions : [];
        const regionTexts = new Set(regions.map((region) => region.text));
        const unlocatedLines = (json.data.lines ?? []).filter((line) => !regionTexts.has(line));
        seeded = [
          ...regions.map((region) => createRow(region)),
          ...unlocatedLines.map((line) => createRow(line)),
        ];
      } catch {
        failed = true;
      }
      if (cancelled) {
        if (fetchedKeyRef.current === fetchKey) fetchedKeyRef.current = null;
        return;
      }
      if (seeded.length === 0) {
        const blank = createRow();
        seeded = [blank];
        focusRowIdRef.current = blank.id;
      }
      setExtractFailed(failed);
      setRows(seeded);
    })();
    return () => {
      cancelled = true;
    };
  }, [i18n.language, isActive, originalImageUrl]);

  useEffect(() => {
    const id = focusRowIdRef.current;
    if (!id || !rows || !isActive) return;
    focusRowIdRef.current = null;
    inputRefs.current.get(id)?.focus();
  }, [isActive, rows]);

  const instruction = useMemo(
    () => buildEditTextInstructionPrompt(getEffectiveTextEdits(rows ?? [])),
    [rows],
  );
  const maskedEligible = useMemo(() => canUseMaskedTextEdit(rows ?? []), [rows]);
  const useMasked = aspectRatioValid && maskedEligible;

  const microUsd = useMemo(() => {
    if (useMasked) {
      return quoteNanoBanana3InpaintMicroUsd({
        inputWidth: naturalWidth,
        inputHeight: naturalHeight,
      }).microUsd;
    }
    return quoteImageMicroUsd({
      modelId: NANO_BANANA_3_MODEL_ID,
      imageSize: "2K",
      numberOfImages: 1,
      referenceImageCount: 1,
    }).microUsd;
  }, [naturalHeight, naturalWidth, useMasked]);

  const updateRow = (id: string, value: string) =>
    setRows(
      (current) =>
        current?.map((row) => (row.id === id ? { ...row, value, deleted: false } : row)) ?? null,
    );

  const toggleDeleteRow = (id: string) =>
    setRows(
      (current) =>
        current?.map((row) => (row.id === id ? { ...row, deleted: !row.deleted } : row)) ?? null,
    );

  const addRow = () => {
    const row = createRow();
    focusRowIdRef.current = row.id;
    setRows((current) => [...(current ?? []), row]);
  };

  const handleSubmit = async () => {
    if (!instruction || isSubmitting || !rows) return;
    try {
      let submitted = false;
      if (useMasked) {
        const boxes = collectChangedTextBboxes(rows);
        submitted = await submitStudioInpaint({
          projectId,
          sourceShape,
          originalImageUrl,
          buildMask: () =>
            renderTextRegionsMaskToPngBlob(boxes, naturalWidth, naturalHeight, maskErrors),
          prompt: instruction,
          displayPrompt: t("imageTools.editText.title"),
        });
      } else {
        submitted = await submitStudioImage({
          projectId,
          sourceShape,
          originalImageUrl,
          prompt: instruction,
          imageSize: "2K",
          displayPrompt: t("imageTools.editText.title"),
        });
      }
      if (submitted) onClose({ restoreView: false });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("imageTools.editText.submitFailed"));
    }
  };

  const viewport = getEditingViewport(editor);
  const sidePos = computeSideCardPosition(
    {
      left: screenBounds.x,
      top: screenBounds.y,
      right: screenBounds.x + screenBounds.w,
      bottom: screenBounds.y + screenBounds.h,
    },
    { width: CARD_WIDTH, height: 340 },
    viewport,
  );
  const showCost = !env.VITE_SELF_HOST_MODE;

  return (
    <>
      <div
        className="pointer-events-auto absolute overflow-hidden rounded-xl border border-border/80 shadow-[0_24px_70px_rgba(0,0,0,0.45)]"
        style={{
          left: screenBounds.x,
          top: screenBounds.y,
          width: screenBounds.w,
          height: screenBounds.h,
        }}
      >
        {(rows ?? []).map((row) => {
          if (!row.bbox) return null;
          const displayBox = mapAssetRectToDisplay(row.bbox, crop);
          if (!displayBox) return null;
          const isActiveRow = activeRowId === row.id;
          const isModified = row.deleted || row.value.trim() !== row.original.trim();
          return (
            <button
              key={row.id}
              type="button"
              data-studio-text-box
              aria-label={row.original}
              onMouseEnter={() => setActiveRowId(row.id)}
              onMouseLeave={() => setActiveRowId((curr) => (curr === row.id ? null : curr))}
              onClick={() => {
                setActiveRowId(row.id);
                inputRefs.current.get(row.id)?.focus();
              }}
              className={cn(
                "absolute rounded-md border transition-all duration-150",
                row.deleted
                  ? "border-destructive/80 bg-destructive/20"
                  : isActiveRow
                    ? "border-primary bg-primary/20 shadow-[0_0_0_2px_hsl(var(--primary)/0.35)]"
                    : isModified
                      ? "border-primary/80 bg-primary/12"
                      : "border-primary/45 bg-primary/8 hover:border-primary hover:bg-primary/15",
              )}
              style={{
                left: `${displayBox.x * 100}%`,
                top: `${displayBox.y * 100}%`,
                width: `${displayBox.w * 100}%`,
                height: `${displayBox.h * 100}%`,
              }}
            />
          );
        })}
      </div>

      {rows === null ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-border/80 bg-popover/95 px-4 py-2 text-xs font-medium text-popover-foreground shadow-xl backdrop-blur-md"
          style={{
            left: screenBounds.x + screenBounds.w / 2,
            top: screenBounds.y + screenBounds.h / 2,
          }}
        >
          {t("imageTools.editText.extracting")}
        </div>
      ) : (
        <div
          role="dialog"
          aria-label={t("imageTools.editText.title")}
          data-studio-text-card
          className="pointer-events-auto absolute z-30 flex w-[320px] flex-col gap-3 rounded-2xl border border-border/80 bg-popover/95 p-4 text-popover-foreground shadow-[0_20px_50px_rgba(0,0,0,0.42)] backdrop-blur-xl"
          style={{ left: sidePos.left, top: Math.max(72, sidePos.top) }}
          onPointerDown={(event) => event.stopPropagation()}
          onWheel={(event) => event.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{t("imageTools.editText.title")}</h2>
            <div className="flex shrink-0 items-center gap-1.5">
              {aspectRatioValid && useMasked && isDownscaledTo2k ? (
                <StudioCapabilityNotice
                  aspectRatioValid={aspectRatioValid}
                  isDownscaledTo2k={isDownscaledTo2k}
                  clampedDimensions={clampedDimensions}
                />
              ) : null}
              <span
                title={!aspectRatioValid ? t("studio.aspectRatioUnsupported") : undefined}
                className="truncate rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
              >
                {useMasked ? t("studio.text.maskedBadge") : t("studio.text.fullImageBadge")}
              </span>
            </div>
          </div>

          {!aspectRatioValid ? (
            <StudioCapabilityNotice
              aspectRatioValid={false}
              isDownscaledTo2k={false}
              clampedDimensions={clampedDimensions}
            />
          ) : null}

          {extractFailed ? (
            <p className="text-xs text-destructive">{t("imageTools.editText.failed")}</p>
          ) : rows.length === 1 && !rows[0].original ? (
            <p className="text-xs text-muted-foreground">{t("imageTools.editText.emptyHint")}</p>
          ) : (
            <p className="text-xs text-muted-foreground">{t("studio.text.hint")}</p>
          )}

          <div className="flex max-h-[260px] flex-col gap-2 overflow-y-auto overscroll-contain pr-0.5">
            {rows.map((row) => {
              const isActiveRow = activeRowId === row.id;
              return (
                <div
                  key={row.id}
                  onPointerEnter={() => setActiveRowId(row.id)}
                  onPointerLeave={() => setActiveRowId((curr) => (curr === row.id ? null : curr))}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg border px-1.5 py-1 transition-colors",
                    isActiveRow ? "border-primary bg-accent/50" : "border-border/80 bg-muted/40",
                  )}
                >
                  <input
                    ref={(element) => {
                      if (element) inputRefs.current.set(row.id, element);
                      else inputRefs.current.delete(row.id);
                    }}
                    type="text"
                    disabled={row.deleted}
                    value={row.deleted ? "" : row.value}
                    placeholder={
                      row.deleted
                        ? t("studio.text.deletedPlaceholder")
                        : t("imageTools.editText.placeholder")
                    }
                    aria-label={row.original || t("imageTools.editText.placeholder")}
                    onFocus={() => setActiveRowId(row.id)}
                    onChange={(event) => updateRow(row.id, event.target.value)}
                    onKeyDown={(event) => {
                      event.stopPropagation();
                      if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                      if (event.metaKey || event.ctrlKey) {
                        event.preventDefault();
                        void handleSubmit();
                      } else {
                        event.preventDefault();
                        event.currentTarget.blur();
                      }
                    }}
                    className={cn(
                      "h-7 flex-1 bg-transparent px-1.5 text-sm text-foreground outline-none placeholder:text-muted-foreground",
                      row.deleted && "line-through opacity-50",
                    )}
                  />
                  {row.original ? (
                    <button
                      type="button"
                      title={
                        row.deleted ? t("studio.text.restoreLine") : t("studio.text.clearLine")
                      }
                      aria-label={
                        row.deleted ? t("studio.text.restoreLine") : t("studio.text.clearLine")
                      }
                      onClick={() => toggleDeleteRow(row.id)}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      {row.deleted ? (
                        <ArrowCounterClockwiseIcon className="h-3.5 w-3.5" />
                      ) : (
                        <TrashIcon className="h-3.5 w-3.5" />
                      )}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1.5 self-start rounded-full px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            {t("imageTools.editText.addLine")}
          </button>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={!instruction || isSubmitting}
              aria-busy={isSubmitting}
              onClick={() => void handleSubmit()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
            >
              {isSubmitting ? (
                <BerryOrbit className="size-3.5" />
              ) : showCost ? (
                <LightningIcon className="h-3.5 w-3.5 text-yellow-400" weight="fill" />
              ) : null}
              {showCost ? <span className="tabular-nums">{costLabel(microUsd)}</span> : null}
              <PendingActionLabel
                pending={isSubmitting}
                label={t("studio.text.submit")}
                pendingLabel={t("studio.text.submitting")}
              />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
