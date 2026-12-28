import {
  expandImageSchema,
  MAX_NODE_FLOW_PROMPT_LENGTH,
  type NodeFlowImageEdit,
  quoteExpandMicroUsd,
  quoteFixedOperationMicroUsd,
  quoteNanoBanana3InpaintMicroUsd,
} from "@repo/shared";
import { type PointerEvent, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { normalizeImagePoint } from "@/components/canvas/annotation-edit-utils";
import { DEFAULT_INPAINT_REMOVAL_PROMPT } from "@/components/canvas/floating-action-bar-utils";
import {
  buildExpandGeometry,
  EXPAND_RATIO_OPTIONS,
  EXPAND_SCALE_OPTIONS,
  type ExpandRatioPreset,
  type ExpandScale,
} from "@/components/canvas/image-expand-utils";
import {
  getStudioMaskCapability,
  renderMaskStrokesToContext,
  renderMaskStrokesToPngBlob,
  type StudioMaskStroke,
} from "@/components/canvas/studio-mask-utils";
import {
  buildUpscaleOptionSections,
  buildUpscaleSubmissionSpec,
  type UpscaleChoice,
} from "@/components/canvas/use-toolbar-upscale-utils";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { billingEnabled, useCostLabel } from "@/lib/billing-display";
import { uploadInpaintMask } from "@/lib/generation-task-submissions";
import { isComposingKey } from "@/lib/ime-keyboard";
import type { NodeFlowImageEditSource } from "@/lib/node-flow-image-edit-types";
import type { FlowImageToolRequest } from "@/lib/node-flow-image-operation";
import { resolveNodeFlowImageGeneration } from "@/lib/node-flow-image-settings";
import { isEditableKeyboardTarget } from "@/lib/overlay-keyboard";
import type { NodeFlowUIContextValue } from "./context";
import { useNodeFlowDialogReturnFocus } from "./dialog-return-focus";
import { ImageRange, imagePresets, useImagePreset } from "./image-presets";

type Operation = NodeFlowImageEdit["operation"] | (typeof imagePresets)[number];
const operations: Operation[] = [
  "remove-background",
  "upscale",
  "expand",
  "repaint",
  "erase",
  ...imagePresets,
];

export function maskPoint(event: PointerEvent<HTMLCanvasElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  return normalizeImagePoint(
    { x: event.clientX, y: event.clientY },
    { x: rect.left, y: rect.top, w: rect.width, h: rect.height },
  );
}

export function FlowImageEditDialog({
  source,
  projectId,
  onSubmit,
  onClose,
  disabled,
}: {
  source: NodeFlowImageEditSource;
  projectId: string;
  onSubmit: NonNullable<NodeFlowUIContextValue["onImageEdit"]>;
  onClose: () => void;
  disabled: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const { t: canvasText } = useTranslation("canvas");
  const costLabel = useCostLabel("approval");
  const returnFocus = useNodeFlowDialogReturnFocus(true, source.nodeId);
  const [operation, setOperation] = useState<Operation>("remove-background");
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [upscale, setUpscale] = useState<UpscaleChoice>("seedvr-x2");
  const [scale, setScale] = useState<ExpandScale>("1.5");
  const [ratio, setRatio] = useState<ExpandRatioPreset>("original");
  const [prompts, setPrompts] = useState({ repaint: "", expand: "" });
  const [brush, setBrush] = useState(6);
  const [strokes, setStrokes] = useState<StudioMaskStroke[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointer = useRef<number | null>(null);
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useLayoutEffect(() => () => pending.current?.abort(), []);

  const preset = useImagePreset(operation);
  const masked = operation === "repaint" || operation === "erase";
  const dims = dimensions ?? source;
  const mask = getStudioMaskCapability(dims.width, dims.height);
  const geometry = buildExpandGeometry(dims, ratio, scale);
  const width = operation === "expand" ? geometry.targetWidth : dims.width;
  const height = operation === "expand" ? geometry.targetHeight : dims.height;
  const base = { projectId, imageData: source.url };
  const expand = { ...base, ...geometry, prompt: prompts.expand.trim() || undefined };
  const sections =
    operation === "upscale"
      ? buildUpscaleOptionSections({
          dims,
          costLabel: billingEnabled ? costLabel : undefined,
          t: canvasText,
        })
      : [];
  const option = sections.flatMap((s) => s.options).find((o) => o.value === upscale);
  const invalid = masked
    ? !mask.aspectRatioValid
    : operation === "expand"
      ? !expandImageSchema.safeParse(expand).success
      : operation === "upscale" && (!option || option.disabled);
  const price = () => {
    if (!billingEnabled) return 0;
    if (invalid || !dimensions) return null;
    try {
      if (preset)
        return resolveNodeFlowImageGeneration(
          { draft: { prompt: preset.prompt, image: preset.image, count: 1 } },
          1,
        ).microUsd;
      if (operation === "upscale") return option?.approvedMicroUsd ?? null;
      if (operation === "expand") return quoteExpandMicroUsd(geometry).microUsd;
      if (masked)
        return quoteNanoBanana3InpaintMicroUsd({
          inputWidth: dims.width,
          inputHeight: dims.height,
          extraReferenceCount: 0,
        }).microUsd;
      return quoteFixedOperationMicroUsd("background-remove").microUsd;
    } catch {
      return null;
    }
  };
  const approvedMicroUsd = price();
  const unavailable =
    disabled ||
    busy ||
    !dimensions ||
    loadFailed ||
    invalid ||
    approvedMicroUsd === null ||
    (preset && !preset.prompt) ||
    (masked && !strokes.length) ||
    (operation === "repaint" && !prompts.repaint.trim());

  useLayoutEffect(() => {
    if (!masked) return;
    const ctx = canvas.current?.getContext("2d");
    if (ctx)
      renderMaskStrokesToContext(
        ctx,
        strokes,
        mask.clampedDimensions.width,
        mask.clampedDimensions.height,
        "preview",
      );
  }, [masked, strokes, mask.clampedDimensions.width, mask.clampedDimensions.height]);

  const undo = () => setStrokes((list) => list.slice(0, -1));
  async function submit() {
    if (unavailable || approvedMicroUsd === null || pending.current || pointer.current !== null)
      return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    try {
      const common = { kind: "image-edit" as const, approvedMicroUsd };
      let request: FlowImageToolRequest;
      switch (operation) {
        case "remove-background":
          request = { ...common, operation, input: base };
          break;
        case "upscale":
          request = {
            ...common,
            operation,
            input: buildUpscaleSubmissionSpec(upscale, base).request,
          };
          break;
        case "expand":
          request = { ...common, operation, input: expand };
          break;
        case "repaint":
        case "erase": {
          const blob = await renderMaskStrokesToPngBlob(strokes, dims.width, dims.height);
          if (!blob) throw new Error(t("aiEdit.maskHint"));
          if (controller.signal.aborted) return;
          const maskData = await uploadInpaintMask(projectId, blob);
          request = {
            ...common,
            operation,
            input: {
              ...base,
              maskData,
              prompt:
                operation === "erase" ? DEFAULT_INPAINT_REMOVAL_PROMPT : prompts.repaint.trim(),
            },
          };
          break;
        }
        default:
          if (!preset) return;
          request = {
            kind: "preset",
            approvedMicroUsd,
            input: { ...base, prompt: preset.prompt, image: preset.image },
          };
      }
      if (controller.signal.aborted) return;
      const inserted = await onSubmit(
        source.nodeId,
        t(`aiEdit.${operation}`),
        request,
        controller.signal,
      );
      if (inserted && !controller.signal.aborted) onClose();
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : t("runFailed"));
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="max-h-[92dvh] w-[min(94vw,760px)] max-w-none overflow-y-auto max-sm:gap-2 max-sm:p-4"
        closeLabel={t("close")}
        onCloseAutoFocus={returnFocus}
        aria-describedby={undefined}
        onKeyDown={(event) => {
          if (
            masked &&
            !busy &&
            !event.defaultPrevented &&
            !isEditableKeyboardTarget(event.target) &&
            !isComposingKey(event.nativeEvent) &&
            !event.shiftKey &&
            (event.ctrlKey || event.metaKey) &&
            event.key.toLowerCase() === "z"
          ) {
            event.preventDefault();
            if (!event.repeat && pointer.current === null) undo();
          }
        }}
      >
        <DialogTitle>{t("aiEdit.title")}</DialogTitle>
        <fieldset className="grid min-w-0 gap-3 text-sm" disabled={busy || disabled}>
          <div className="flex flex-wrap gap-1">
            {operations.map((item) => (
              <Button
                type="button"
                key={item}
                size="sm"
                className="aria-pressed:bg-primary/15 aria-pressed:text-primary max-sm:h-8 max-sm:px-2 max-sm:text-xs"
                variant="ghost"
                aria-pressed={operation === item}
                onClick={() => {
                  setOperation(item);
                  setError("");
                }}
              >
                {t(`aiEdit.${item}`)}
              </Button>
            ))}
          </div>
          <div className={preset ? "grid min-w-0 items-stretch gap-4 sm:grid-cols-2" : "contents"}>
            <div className="grid min-w-0 place-items-center rounded-xl bg-muted py-3">
              <div
                className="relative outline outline-dashed outline-border [--preview-height:30dvh] max-sm:[--preview-height:15dvh]"
                style={{
                  aspectRatio: width / height,
                  width: `min(100%, calc(${preset ? "var(--preview-height)" : "44dvh"} * ${width / height}))`,
                }}
              >
                <CdnImage
                  src={source.url}
                  alt={source.title}
                  draggable={false}
                  className="absolute"
                  style={{
                    width: `${(dims.width * 100) / width}%`,
                    height: `${(dims.height * 100) / height}%`,
                    left: `${operation === "expand" ? (geometry.offsetX * 100) / width : 0}%`,
                    top: `${operation === "expand" ? (geometry.offsetY * 100) / height : 0}%`,
                  }}
                  onLoad={(e) => {
                    setDimensions({
                      width: e.currentTarget.naturalWidth,
                      height: e.currentTarget.naturalHeight,
                    });
                    setLoadFailed(false);
                  }}
                  onError={() => setLoadFailed(true)}
                />
                {masked && (
                  <canvas
                    ref={canvas}
                    {...mask.clampedDimensions}
                    className="absolute inset-0 h-full w-full touch-none cursor-crosshair"
                    aria-label={t("aiEdit.maskHint")}
                    onPointerDown={(event) => {
                      if (
                        !dimensions ||
                        busy ||
                        disabled ||
                        event.button !== 0 ||
                        pointer.current !== null
                      )
                        return;
                      event.currentTarget.setPointerCapture(event.pointerId);
                      pointer.current = event.pointerId;
                      const point = maskPoint(event);
                      setStrokes((list) => [
                        ...list,
                        { mode: "paint", sizeNormalized: brush / 100, points: [point] },
                      ]);
                    }}
                    onPointerMove={(event) => {
                      if (pointer.current !== event.pointerId) return;
                      const point = maskPoint(event);
                      setStrokes((list) => {
                        const stroke = list.at(-1);
                        return stroke
                          ? [...list.slice(0, -1), { ...stroke, points: [...stroke.points, point] }]
                          : list;
                      });
                    }}
                    onPointerCancel={(event) => {
                      if (pointer.current === event.pointerId) {
                        pointer.current = null;
                        undo();
                      }
                    }}
                    onPointerUp={(event) => {
                      if (pointer.current === event.pointerId) pointer.current = null;
                    }}
                    onLostPointerCapture={(event) => {
                      if (pointer.current === event.pointerId) {
                        pointer.current = null;
                        undo();
                      }
                    }}
                  />
                )}
              </div>
            </div>
            {preset?.controls}
          </div>
          {masked && (
            <div className="flex flex-wrap items-center gap-2">
              <ImageRange
                label={t("aiEdit.brush")}
                value={brush}
                onChange={setBrush}
                min={1}
                max={25}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!strokes.length}
                onClick={undo}
              >
                {t("undo")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!strokes.length}
                onClick={() => setStrokes([])}
              >
                {t("aiEdit.clear")}
              </Button>
              {!strokes.length && (
                <span className="text-muted-foreground">{t("aiEdit.maskHint")}</span>
              )}
            </div>
          )}
          {operation === "expand" && (
            <div className="flex flex-wrap items-center gap-3">
              <label>
                {t("aiEdit.ratio")}{" "}
                <select
                  className="rounded-md bg-muted p-2"
                  value={ratio}
                  onChange={(e) => setRatio(e.target.value as ExpandRatioPreset)}
                >
                  {EXPAND_RATIO_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r === "original" ? t("aiEdit.original") : r}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("aiEdit.scale")}{" "}
                <select
                  className="rounded-md bg-muted p-2"
                  value={scale}
                  onChange={(e) => setScale(e.target.value as ExpandScale)}
                >
                  {EXPAND_SCALE_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}×
                    </option>
                  ))}
                </select>
              </label>
              <span>
                {width} × {height}
              </span>
            </div>
          )}
          {operation === "upscale" && (
            <div className="grid gap-2">
              {sections.map((section) => (
                <div key={section.id} className="flex flex-wrap items-center gap-2">
                  <span>{section.label}</span>
                  {section.options.map((item) => (
                    <Button
                      key={item.value}
                      type="button"
                      size="sm"
                      variant={item.value === upscale ? "secondary" : "ghost"}
                      aria-pressed={item.value === upscale}
                      disabled={item.disabled}
                      title={item.disabledReason ?? item.description}
                      onClick={() => setUpscale(item.value)}
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
              ))}
            </div>
          )}
          {(operation === "repaint" || operation === "expand") && (
            <textarea
              className="resize-none rounded-lg border border-border bg-muted p-3"
              maxLength={operation === "expand" ? 2000 : MAX_NODE_FLOW_PROMPT_LENGTH}
              aria-label={t(`aiEdit.${operation}Prompt`)}
              placeholder={t(`aiEdit.${operation}Prompt`)}
              value={prompts[operation]}
              onChange={(event) => setPrompts({ ...prompts, [operation]: event.target.value })}
            />
          )}
          {preset && !preset.prompt && <span role="alert">{t("missingPrompt")}</span>}
          {(error || loadFailed || (dimensions && (invalid || approvedMicroUsd === null))) && (
            <div role="alert" className="text-destructive">
              {error ||
                (loadFailed
                  ? t("aiEdit.loadFailed")
                  : (option?.disabledReason ?? t("aiEdit.invalid")))}
            </div>
          )}
          <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-3 bg-dialog py-1">
            {billingEnabled && approvedMicroUsd !== null && (
              <span>{t("composer.estimate", { cost: costLabel(approvedMicroUsd) })}</span>
            )}
            <Button type="button" disabled={!!unavailable} onClick={() => void submit()}>
              {t(busy ? "aiEdit.loading" : "aiEdit.create")}
            </Button>
          </div>
        </fieldset>
      </DialogContent>
    </Dialog>
  );
}
