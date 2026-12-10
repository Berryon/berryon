import { SparkleIcon } from "@phosphor-icons/react";
import {
  NANO_BANANA_3_MODEL_ID,
  quoteImageMicroUsd,
  quoteNanoBanana3InpaintMicroUsd,
  type RecognizePointBbox,
  type RecognizePointCandidate,
} from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLImageShape, type TLShapeId, useEditor } from "tldraw";
import { env } from "@/env";
import { api } from "@/lib/api";
import { useCostLabel } from "@/lib/billing-display";
import { type AnnotationScreenBounds, getEditingViewport } from "./annotation-edit-overlay-layout";
import type { NormalizedRect } from "./annotation-edit-types";
import { normalizeDragRect, normalizeImagePoint } from "./annotation-edit-utils";
import { DEFAULT_INPAINT_REMOVAL_PROMPT } from "./floating-action-bar-utils";
import {
  buildObjectExtractPrompt,
  buildObjectRecolorPrompt,
  computeAnchoredPillPosition,
  normalizeHexColor,
  OBJECT_RECOLOR_SWATCHES,
  padAndRenderBboxMaskToPngFile,
  toRecognizePointBbox,
} from "./studio-mask-utils";
import { type StudioObjectActionPanel, StudioObjectActionPill } from "./studio-object-action-pill";
import { renderCandidateThumb } from "./touch-edit-recognition";
import { useStudioTaskSubmission } from "./use-studio-task-submission";

interface StudioObjectTabProps {
  projectId: string;
  shapeId: TLShapeId;
  sourceShape: TLImageShape;
  originalImageUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  screenBounds: AnnotationScreenBounds;
  onClose: (options?: { restoreView?: boolean }) => void;
  onSendToAgent?: (shapeId: TLShapeId) => void;
}

export function StudioObjectTab({
  projectId,
  shapeId,
  sourceShape,
  originalImageUrl,
  naturalWidth,
  naturalHeight,
  screenBounds,
  onClose,
  onSendToAgent,
}: StudioObjectTabProps) {
  const editor = useEditor();
  const { t, i18n } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const { submitStudioInpaint, submitStudioImage, isSubmitting } = useStudioTaskSubmission(editor);

  const [isDetecting, setIsDetecting] = useState(false);
  const [candidates, setCandidates] = useState<RecognizePointCandidate[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [fallbackBbox, setFallbackBbox] = useState<RecognizePointBbox | null>(null);
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const [draftRect, setDraftRect] = useState<NormalizedRect | null>(null);
  const [actionPanel, setActionPanel] = useState<StudioObjectActionPanel>("none");
  const [editPrompt, setEditPrompt] = useState("");
  const [recolorHex, setRecolorHex] = useState<string>(OBJECT_RECOLOR_SWATCHES[5]);

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const selectedCandidate = candidates[selectedIndex];
  const activeBbox = selectedCandidate?.bbox ?? fallbackBbox;
  const activeLabel = selectedCandidate?.label ?? t("studio.object.selectedFallback");

  useEffect(() => {
    if (candidates.length <= 1) {
      setThumbs({});
      return;
    }
    let cancelled = false;
    void Promise.all(
      candidates.map(async (candidate, index) => {
        const thumb = await renderCandidateThumb(originalImageUrl, candidate.bbox);
        return [index, thumb] as const;
      }),
    ).then((entries) => {
      if (cancelled) return;
      const next: Record<number, string> = {};
      for (const [index, thumb] of entries) {
        if (thumb) next[index] = thumb;
      }
      setThumbs(next);
    });
    return () => {
      cancelled = true;
    };
  }, [candidates, originalImageUrl]);

  const recognizeSelection = useCallback(
    async (x: number, y: number, rect?: NormalizedRect) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsDetecting(true);
      setActionPanel("none");

      const defaultBox: RecognizePointBbox = rect
        ? toRecognizePointBbox(rect)
        : {
            x: Math.max(0, x - 0.1),
            y: Math.max(0, y - 0.1),
            width: Math.min(0.2, 1 - Math.max(0, x - 0.1)),
            height: Math.min(0.2, 1 - Math.max(0, y - 0.1)),
          };
      setFallbackBbox(defaultBox);

      try {
        const response = await api.api["ai-images"]["recognize-point"].$post(
          {
            json: {
              imageUrl: originalImageUrl,
              x,
              y,
              ...(rect
                ? { area: { x1: rect.x, y1: rect.y, x2: rect.x + rect.w, y2: rect.y + rect.h } }
                : {}),
              locale: i18n.language,
            },
          },
          { init: { signal: controller.signal } },
        );
        if (controller.signal.aborted || !response.ok) return;
        const payload = (await response.json()) as {
          success?: boolean;
          data?: { objectLabel: string | null; candidates: RecognizePointCandidate[] };
        };
        if (!payload.success || !payload.data || controller.signal.aborted) return;

        if (payload.data.candidates.length > 0) {
          setCandidates(payload.data.candidates);
          setSelectedIndex(0);
        } else if (payload.data.objectLabel) {
          setCandidates([{ label: payload.data.objectLabel, bbox: defaultBox }]);
          setSelectedIndex(0);
        } else {
          setCandidates([]);
          setSelectedIndex(0);
        }
      } catch {
        // Fallback box remains usable even if recognition fails or is cancelled.
      } finally {
        if (abortRef.current === controller) setIsDetecting(false);
      }
    },
    [i18n.language, originalImageUrl],
  );

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (isSubmitting || event.button !== 0) return;
    event.preventDefault();
    pointerStartRef.current = { x: event.clientX, y: event.clientY };
    setDraftRect(null);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) return;
    setDraftRect(normalizeDragRect(start, { x: event.clientX, y: event.clientY }, screenBounds));
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start) return;
    pointerStartRef.current = null;
    const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    setDraftRect(null);

    if (distance >= 6) {
      const rect = normalizeDragRect(start, { x: event.clientX, y: event.clientY }, screenBounds);
      if (rect.w >= 0.02 && rect.h >= 0.02) {
        void recognizeSelection(rect.x + rect.w / 2, rect.y + rect.h / 2, rect);
      }
      return;
    }

    const pt = normalizeImagePoint({ x: event.clientX, y: event.clientY }, screenBounds);
    void recognizeSelection(pt.x, pt.y);
  };

  const runMaskedObjectAction = async (prompt: string, displayPrompt?: string) => {
    if (!activeBbox || isSubmitting) return;
    try {
      const maskFile = await padAndRenderBboxMaskToPngFile(activeBbox, naturalWidth, naturalHeight);
      const submitted = await submitStudioInpaint({
        projectId,
        sourceShape,
        originalImageUrl,
        maskBlob: maskFile,
        prompt,
        displayPrompt,
      });
      if (submitted) {
        toast.success(t("studio.object.submitted"));
        onClose({ restoreView: false });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("studio.object.failed"));
    }
  };

  const handleEditSubmit = async () => {
    const trimmed = editPrompt.trim();
    if (!trimmed) return;
    await runMaskedObjectAction(
      `Edit only the selected ${activeLabel}: ${trimmed}. Keep all unmasked surroundings, lighting, and perspective natural and consistent.`,
      trimmed,
    );
  };

  const handleRecolorSubmit = async () => {
    const normalized = normalizeHexColor(recolorHex);
    if (!normalized) {
      toast.error(t("studio.object.recolorInvalidHex"));
      return;
    }
    await runMaskedObjectAction(
      buildObjectRecolorPrompt(activeLabel, normalized),
      `${t("studio.object.actions.recolor")}: ${activeLabel} (${normalized})`,
    );
  };

  const handleExtract = async () => {
    if (isSubmitting) return;
    try {
      const submitted = await submitStudioImage({
        projectId,
        sourceShape,
        originalImageUrl,
        prompt: buildObjectExtractPrompt(activeLabel),
        background: "transparent",
        imageSize: "2K",
        displayPrompt: `${t("studio.object.actions.extract")}: ${activeLabel}`,
      });
      if (submitted) {
        toast.success(t("studio.object.submitted"));
        onClose({ restoreView: false });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("studio.object.failed"));
    }
  };

  const inpaintCostMicroUsd = useMemo(
    () =>
      quoteNanoBanana3InpaintMicroUsd({
        inputWidth: naturalWidth,
        inputHeight: naturalHeight,
      }).microUsd,
    [naturalHeight, naturalWidth],
  );
  const extractCostMicroUsd = useMemo(
    () =>
      quoteImageMicroUsd({
        modelId: NANO_BANANA_3_MODEL_ID,
        imageSize: "2K",
        numberOfImages: 1,
        referenceImageCount: 1,
      }).microUsd,
    [],
  );

  const viewport = getEditingViewport(editor);
  const pillWidth = Math.min(390, Math.max(260, viewport.w - 24));
  const pillHeight = actionPanel === "none" ? 64 : 156;
  const pillPos = activeBbox
    ? computeAnchoredPillPosition(activeBbox, screenBounds, viewport, {
        width: pillWidth,
        height: pillHeight,
      })
    : null;

  return (
    <>
      <div
        className="pointer-events-auto absolute touch-none cursor-crosshair overflow-hidden rounded-xl border border-border/80 shadow-[0_24px_70px_rgba(0,0,0,0.45)]"
        style={{
          left: screenBounds.x,
          top: screenBounds.y,
          width: screenBounds.w,
          height: screenBounds.h,
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerStartRef.current = null;
          setDraftRect(null);
        }}
      >
        {activeBbox && !draftRect ? (
          <div
            data-studio-object-bbox
            className="pointer-events-none absolute rounded-lg border-2 border-primary bg-primary/12 shadow-[0_0_0_3px_hsl(var(--primary)/0.25),0_0_24px_hsl(var(--primary)/0.35)] transition-all duration-150"
            style={{
              left: `${activeBbox.x * 100}%`,
              top: `${activeBbox.y * 100}%`,
              width: `${activeBbox.width * 100}%`,
              height: `${activeBbox.height * 100}%`,
            }}
          >
            <span className="absolute -top-6 left-0 max-w-[200px] truncate rounded-md bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground shadow-sm">
              {isDetecting ? t("studio.object.detecting") : activeLabel}
            </span>
          </div>
        ) : null}

        {draftRect ? (
          <div
            className="pointer-events-none absolute rounded-md border-2 border-dashed border-primary bg-primary/10"
            style={{
              left: `${draftRect.x * 100}%`,
              top: `${draftRect.y * 100}%`,
              width: `${draftRect.w * 100}%`,
              height: `${draftRect.h * 100}%`,
            }}
          />
        ) : null}
      </div>

      {activeBbox && pillPos ? (
        <StudioObjectActionPill
          left={pillPos.left}
          top={pillPos.top}
          width={pillWidth}
          candidates={candidates}
          selectedIndex={selectedIndex}
          onSelectCandidate={setSelectedIndex}
          thumbs={thumbs}
          activeLabel={activeLabel}
          actionPanel={actionPanel}
          onToggleActionPanel={(panel) =>
            setActionPanel((prev) => (prev === panel ? "none" : panel))
          }
          editPrompt={editPrompt}
          onEditPromptChange={setEditPrompt}
          onEditSubmit={() => void handleEditSubmit()}
          recolorHex={recolorHex}
          onRecolorHexChange={setRecolorHex}
          onRecolorSubmit={() => void handleRecolorSubmit()}
          onExtract={() => void handleExtract()}
          onRemove={() =>
            void runMaskedObjectAction(
              DEFAULT_INPAINT_REMOVAL_PROMPT,
              `${t("studio.object.actions.remove")}: ${activeLabel}`,
            )
          }
          isSubmitting={isSubmitting}
          showCost={!env.VITE_SELF_HOST_MODE}
          inpaintCostLabel={costLabel(inpaintCostMicroUsd)}
          extractCostLabel={costLabel(extractCostMicroUsd)}
        />
      ) : null}

      <div
        className="pointer-events-auto absolute bottom-6 flex -translate-x-1/2 items-center justify-between gap-3 rounded-full border border-border/80 bg-popover/95 px-4 py-2 text-xs text-muted-foreground shadow-lg backdrop-blur-xl"
        style={{
          left: viewport.x + viewport.w / 2,
          maxWidth: Math.min(560, viewport.w - 24),
        }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <span className="truncate">
          {isDetecting ? t("studio.object.detecting") : t("studio.object.emptyHint")}
        </span>
        {onSendToAgent ? (
          <button
            type="button"
            onClick={() => {
              onClose({ restoreView: false });
              onSendToAgent(shapeId);
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-muted/80 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            <SparkleIcon className="h-3.5 w-3.5" />
            <span>{t("studio.sendToAgent")}</span>
          </button>
        ) : null}
      </div>
    </>
  );
}
