import { LightningIcon, PlusIcon, XIcon } from "@phosphor-icons/react";
import { buildEditTextInstructionPrompt, quoteImageMicroUsd } from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLImageShape, type TLShapeId, useEditor, useValue } from "tldraw";
import { env } from "@/env";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { useCostLabel } from "@/lib/billing-display";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { writeGenerationBinding } from "@/lib/generation-binding";
import { submitGenerationCommand } from "@/lib/generation-command-headers";
import { createDefaultGenerationParams } from "@/lib/generation-params";
import { createPlaceholderShape, type ImageMeta, removePlaceholderShape } from "@/lib/image-assets";
import { isComposingKey } from "@/lib/ime-keyboard";
import { hasOpenRadixOverlay } from "@/lib/overlay-keyboard";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { computeSideCardPosition, deriveInitialParams } from "./floating-action-bar-utils";
import { useDockSafeViewport } from "./floating-toolbar";

const CARD_WIDTH = 300;

interface TextRow {
  id: string;
  original: string;
  value: string;
}

interface ImageEditTextPopoverProps {
  shapeId: TLShapeId;
  onClose: () => void;
}

function createRow(original = ""): TextRow {
  return { id: crypto.randomUUID(), original, value: original };
}

/**
 * Lovart-style `Edit text`: reads the text lines from the image, lets the user rewrite each one
 * in place, then runs a reference-image edit that changes only that text.
 */
export function ImageEditTextPopover({ shapeId, onClose }: ImageEditTextPopoverProps) {
  const editor = useEditor();
  const { t, i18n } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const { data: session } = useSession();
  const projectId = useAIStore((s) => s.projectId);
  const viewport = useDockSafeViewport(editor);
  const focusRowIdRef = useRef<string | null>(null);
  const inputRefs = useRef(new Map<string, HTMLInputElement>());
  const [cardHeight, setCardHeight] = useState(240);
  const [rows, setRows] = useState<TextRow[] | null>(null);
  const [extractFailed, setExtractFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const imageUrl = useValue("edit text image url", () => {
    const shape = editor.getShape(shapeId);
    if (shape?.type !== "image") return null;
    const assetId = (shape as TLImageShape).props.assetId;
    const asset = assetId ? editor.getAsset(assetId) : undefined;
    return asset?.props.src || null;
  }, [editor, shapeId]);

  const imageRect = useValue("edit text image rect", () => {
    const bounds = editor.getShapePageBounds(shapeId);
    if (!bounds) return null;
    const topLeft = editor.pageToScreen({ x: bounds.x, y: bounds.y });
    const bottomRight = editor.pageToScreen({ x: bounds.maxX, y: bounds.maxY });
    return { left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y };
  }, [editor, shapeId]);

  useEffect(() => {
    if (!imageUrl) {
      setExtractFailed(true);
      setRows([createRow()]);
      return;
    }
    let cancelled = false;
    setRows(null);
    setExtractFailed(false);
    void (async () => {
      let lines: string[] = [];
      let failed = false;
      try {
        const response = await submitGenerationCommand((headers) =>
          api.api["ai-images"]["extract-text"].$post(
            { json: { imageUrl, locale: i18n.language } },
            { headers },
          ),
        );
        const json = await response.json();
        if (!json.success) throw new Error("extract-text-failed");
        lines = json.data.lines;
      } catch {
        failed = true;
      }
      if (cancelled) return;
      const seeded = lines.length > 0 ? lines.map((line) => createRow(line)) : [createRow()];
      // An empty result still gives the user one row to type into.
      if (lines.length === 0) focusRowIdRef.current = seeded[0].id;
      setExtractFailed(failed);
      setRows(seeded);
    })();
    return () => {
      cancelled = true;
    };
  }, [imageUrl, i18n.language]);

  const observerRef = useRef<ResizeObserver | null>(null);
  const setCardElement = useCallback((element: HTMLDivElement | null) => {
    observerRef.current?.disconnect();
    if (!element) return;
    const observer = new ResizeObserver(() => setCardHeight(element.offsetHeight));
    observer.observe(element);
    setCardHeight(element.offsetHeight);
    observerRef.current = observer;
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        isComposingKey(event) ||
        event.key !== "Escape" ||
        hasOpenRadixOverlay()
      ) {
        return;
      }
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [onClose]);

  useEffect(() => {
    const id = focusRowIdRef.current;
    if (!id || !rows) return;
    focusRowIdRef.current = null;
    inputRefs.current.get(id)?.focus();
  }, [rows]);

  const instruction = useMemo(
    () =>
      buildEditTextInstructionPrompt(
        (rows ?? []).map((row) => ({ original: row.original, replacement: row.value })),
      ),
    [rows],
  );

  // Match the source image's model and framing; fall back to the default when it can't take references.
  const params = useMemo(() => {
    const shape = editor.getShape(shapeId);
    const derived = deriveInitialParams({
      type: "single-image",
      shapeId,
      image: { id: shapeId, src: imageUrl ?? "", meta: shape?.meta as ImageMeta | undefined },
    });
    return (derived.currentModel.maxReferenceImages ?? 0) > 0
      ? derived
      : createDefaultGenerationParams();
  }, [editor, shapeId, imageUrl]);

  const microUsd = useMemo(
    () =>
      quoteImageMicroUsd({
        modelId: params.currentModel.id,
        imageSize: params.imageSize,
        numberOfImages: 1,
        referenceImageCount: 1,
        quality: params.quality,
        aspectRatio: params.aspectRatio,
        width: params.width,
        height: params.height,
      }).microUsd,
    [params],
  );

  const updateRow = (id: string, value: string) =>
    setRows((current) => current?.map((row) => (row.id === id ? { ...row, value } : row)) ?? null);

  const addRow = () => {
    const row = createRow();
    focusRowIdRef.current = row.id;
    setRows((current) => [...(current ?? []), row]);
  };

  const handleRun = async () => {
    const userId = session?.user.id;
    if (!instruction || !imageUrl || !projectId || !userId || submitting) return;
    setSubmitting(true);
    let placeholderShapeId: string | null = null;
    try {
      if (await promptFirstPurchase(userId)) return;
      if (useAIStore.getState().projectId !== projectId) return;
      const source = editor.getShape(shapeId);
      if (source?.type !== "image") return;
      const sourceProps = (source as TLImageShape).props;
      const aspectRatio = `${sourceProps.w}:${sourceProps.h}`;
      const model = params.currentModel;
      placeholderShapeId = createPlaceholderShape(editor, {
        taskId: `pending-edit-text:${crypto.randomUUID()}`,
        outputIndex: 0,
        aspectRatio,
        modelId: model.id,
        modelName: t("imageTools.editText.title"),
        prompt: instruction,
        imageSize: params.imageSize,
        mediaType: "image",
        source: "generating",
        position: placePlaceholderNextToShape(editor, source.id, aspectRatio),
      });
      requestCanvasSave();

      const store = useGenerationTaskStore.getState();
      const task = await store.submitImageTask({
        projectId,
        prompt: instruction,
        model: model.id,
        aspectRatio: params.aspectRatio,
        imageSize: params.imageSize,
        numberOfImages: 1,
        referenceImages: [imageUrl],
        quality: params.quality,
        width: params.width,
        height: params.height,
        midjourneyOptions: params.midjourneyOptions,
      });
      const placeholder = editor.getShape(placeholderShapeId as TLShapeId);
      if (placeholder?.type === "image") {
        editor.updateShape({
          id: placeholder.id,
          type: "image",
          meta: writeGenerationBinding(
            { ...(placeholder.meta as ImageMeta), taskId: task.id, prompt: instruction },
            { version: 1, taskId: task.id, outputIndex: 0, status: "pending", mediaType: "image" },
          ),
        });
        store.bindTask(task, placeholderShapeId);
      }
      requestCanvasSave();
      onClose();
    } catch (error) {
      if (placeholderShapeId) {
        removePlaceholderShape(editor, placeholderShapeId);
        requestCanvasSave();
      }
      toast.error(error instanceof Error ? error.message : t("imageTools.editText.submitFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  if (!imageRect) return null;

  if (rows === null) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-image-edit-text-loading
        data-canvas-shortcuts="off"
        className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10 bg-neutral-900/80 px-4 py-2 text-sm font-medium text-neutral-50 shadow-xl backdrop-blur-md"
        style={{
          left: (imageRect.left + imageRect.right) / 2,
          top: (imageRect.top + imageRect.bottom) / 2,
        }}
      >
        {t("imageTools.editText.extracting")}
      </div>
    );
  }

  const position = computeSideCardPosition(
    imageRect,
    { width: CARD_WIDTH, height: cardHeight },
    viewport,
  );
  const showCost = !env.VITE_SELF_HOST_MODE;

  return (
    <div
      ref={setCardElement}
      role="dialog"
      aria-label={t("imageTools.editText.title")}
      data-image-edit-text-popover
      data-canvas-shortcuts="off"
      className="pointer-events-auto fixed z-50 flex w-[300px] flex-col gap-3 rounded-2xl border border-white/10 bg-neutral-900/95 p-4 text-neutral-50 shadow-2xl backdrop-blur-md"
      style={{ left: position.left, top: position.top }}
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{t("imageTools.editText.title")}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("imageTools.editText.close")}
          className="flex h-6 w-6 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-white/10 hover:text-neutral-50"
        >
          <XIcon className="h-3.5 w-3.5" />
        </button>
      </div>
      {extractFailed ? (
        <p className="text-xs text-amber-300">{t("imageTools.editText.failed")}</p>
      ) : rows.length === 1 && !rows[0].original ? (
        <p className="text-xs text-neutral-400">{t("imageTools.editText.emptyHint")}</p>
      ) : null}
      <div className="flex max-h-[240px] flex-col gap-2 overflow-y-auto overscroll-contain">
        {rows.map((row) => (
          <input
            key={row.id}
            ref={(element) => {
              if (element) inputRefs.current.set(row.id, element);
              else inputRefs.current.delete(row.id);
            }}
            type="text"
            value={row.value}
            placeholder={t("imageTools.editText.placeholder")}
            aria-label={row.original || t("imageTools.editText.placeholder")}
            onChange={(event) => updateRow(row.id, event.target.value)}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Enter" && !isComposingKey(event.nativeEvent)) void handleRun();
            }}
            className="h-9 w-full rounded-lg border border-white/10 bg-white/5 px-3 text-sm text-neutral-50 outline-none placeholder:text-neutral-500 focus:border-white/30"
          />
        ))}
      </div>
      <button
        type="button"
        onClick={addRow}
        className="inline-flex items-center gap-1.5 self-start rounded-full px-2 py-1 text-xs font-medium text-neutral-300 transition-colors hover:bg-white/10 hover:text-neutral-50"
      >
        <PlusIcon className="h-3.5 w-3.5" />
        {t("imageTools.editText.addLine")}
      </button>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="h-8 rounded-full px-3 text-xs font-medium text-neutral-300 transition-colors hover:bg-white/10 hover:text-neutral-50"
        >
          {t("imageTools.editText.cancel")}
        </button>
        <button
          type="button"
          onClick={() => void handleRun()}
          disabled={!instruction || submitting}
          aria-busy={submitting}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-neutral-500"
        >
          <span>{t("imageTools.editText.run")}</span>
          {showCost ? (
            <>
              <LightningIcon className="h-3.5 w-3.5 text-yellow-400" weight="fill" />
              <span>{costLabel(microUsd)}</span>
            </>
          ) : null}
        </button>
      </div>
    </div>
  );
}
