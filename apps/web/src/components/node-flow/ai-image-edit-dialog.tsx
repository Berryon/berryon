import {
  MAX_NODE_FLOW_PROMPT_LENGTH,
  type NodeFlowImageEdit,
  quoteNanoBanana3InpaintMicroUsd,
} from "@repo/shared";
import { type PointerEvent, useId, useLayoutEffect, useRef, useState } from "react";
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
  type UpscaleChoice,
} from "@/components/canvas/use-toolbar-upscale-utils";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useBillingEnabled, useCostLabel } from "@/lib/billing-display";
import { uploadInpaintMask } from "@/lib/generation-task-submissions";
import { isComposingKey } from "@/lib/ime-keyboard";
import type { NodeFlowImageEditSource } from "@/lib/node-flow-image-edit-types";
import type { FlowImageToolRequest } from "@/lib/node-flow-image-operation";
import { buildImageEdit } from "@/lib/node-flow-media-requests";
import { isEditableKeyboardTarget } from "@/lib/overlay-keyboard";
import { cn } from "@/lib/utils";
import type { NodeFlowUIContextValue } from "./context";
import { type imagePresets, useImagePreset } from "./image-presets";
import {
  MediaToolDialog,
  ToolChoices,
  ToolField,
  ToolRange,
  toolTextareaClass,
} from "./media-tool-dialog";

export type FlowImageOperation = NodeFlowImageEdit["operation"] | (typeof imagePresets)[number];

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
  operation = "remove-background",
}: {
  source: NodeFlowImageEditSource;
  projectId: string;
  onSubmit: NonNullable<NodeFlowUIContextValue["onImageEdit"]>;
  onClose: () => void;
  disabled: boolean;
  operation?: FlowImageOperation;
}) {
  const { t } = useTranslation("nodeFlow");
  const { t: canvasText } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const billingEnabled = useBillingEnabled();
  const promptId = useId();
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

  const settings = useImagePreset(operation, { image: source.url, disabled: busy || disabled });
  const preset = settings?.image ? settings : null;
  const masked = operation === "repaint" || operation === "erase";
  const dims = dimensions ?? source;
  const mask = getStudioMaskCapability(dims.width, dims.height);
  const geometry = buildExpandGeometry(dims, ratio, scale);
  const width = operation === "expand" ? geometry.targetWidth : dims.width;
  const height = operation === "expand" ? geometry.targetHeight : dims.height;
  const base = { projectId, imageData: source.url };
  const sections =
    operation === "upscale"
      ? buildUpscaleOptionSections({
          dims,
          costLabel: billingEnabled ? costLabel : undefined,
          t: canvasText,
        })
      : [];
  const option = sections.flatMap((s) => s.options).find((o) => o.value === upscale);
  const prepared =
    !masked && dimensions
      ? buildImageEdit({
          operation,
          base,
          geometry,
          prompt: prompts.expand,
          option,
          preset,
          angle: settings?.angle,
          billingEnabled,
        })
      : null;
  const invalid = masked ? !mask.aspectRatioValid : !prepared;
  const price = () => {
    if (!masked) return prepared?.approvedMicroUsd ?? null;
    if (!billingEnabled) return 0;
    if (invalid || !dimensions) return null;
    try {
      return quoteNanoBanana3InpaintMicroUsd({
        inputWidth: dims.width,
        inputHeight: dims.height,
        extraReferenceCount: 0,
      }).microUsd;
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
      let request: FlowImageToolRequest;
      if (masked) {
        const blob = await renderMaskStrokesToPngBlob(strokes, dims.width, dims.height);
        if (!blob) throw new Error(t("aiEdit.maskHint"));
        if (controller.signal.aborted) return;
        const maskData = await uploadInpaintMask(projectId, blob);
        request = {
          kind: "image-edit",
          approvedMicroUsd,
          operation,
          input: {
            ...base,
            maskData,
            prompt: operation === "erase" ? DEFAULT_INPAINT_REMOVAL_PROMPT : prompts.repaint.trim(),
          },
        };
      } else {
        if (!prepared) return;
        request = prepared;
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

  const locked = busy || disabled;
  const shown =
    error ||
    (loadFailed && t("aiEdit.loadFailed")) ||
    (dimensions &&
      (invalid || approvedMicroUsd === null) &&
      (preset && !preset.prompt
        ? t("missingPrompt")
        : (option?.disabledReason ?? t("aiEdit.invalid"))));
  const image = (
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
  );

  return (
    <MediaToolDialog
      nodeId={source.nodeId}
      title={t(`aiEdit.${operation}`)}
      busy={busy}
      onClose={onClose}
      error={shown || null}
      submit={{
        label: t("aiEdit.create"),
        price: billingEnabled && approvedMicroUsd !== null ? costLabel(approvedMicroUsd) : null,
        disabled: !!unavailable,
        onSubmit: () => void submit(),
      }}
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
      preview={
        <div
          className={cn(
            "relative [--preview-height:min(56dvh,520px)] max-sm:[--preview-height:26dvh]",
            operation === "expand" && "rounded-[4px] outline-1 outline-dashed outline-border",
          )}
          style={{
            aspectRatio: width / height,
            width: `min(100%, calc(var(--preview-height) * ${width / height}))`,
          }}
        >
          {image}
          {settings?.hint && (
            <>
              <span
                aria-hidden
                data-light-hint
                className="pointer-events-none absolute inset-0 mix-blend-hard-light"
                style={{ background: settings.hint }}
              />
              <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-background/80 px-2 py-0.5 text-[11px] text-muted-foreground">
                {t("light.hint")}
              </span>
            </>
          )}
          {masked && (
            <canvas
              ref={canvas}
              {...mask.clampedDimensions}
              className="absolute inset-0 h-full w-full touch-none cursor-crosshair"
              aria-label={t("aiEdit.maskHint")}
              onPointerDown={(event) => {
                if (!dimensions || locked || event.button !== 0 || pointer.current !== null) return;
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
      }
    >
      {operation === "remove-background" ? null : (
        <fieldset className="grid min-w-0 gap-5" disabled={locked}>
          {settings?.controls}
          {masked && (
            <>
              <p className="text-xs text-muted-foreground">{t("aiEdit.maskHint")}</p>
              <ToolRange
                label={t("aiEdit.brush")}
                value={brush}
                onChange={setBrush}
                min={1}
                max={25}
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 flex-1 text-xs"
                  disabled={!strokes.length}
                  onClick={undo}
                >
                  {t("undo")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 flex-1 text-xs"
                  disabled={!strokes.length}
                  onClick={() => setStrokes([])}
                >
                  {t("aiEdit.clear")}
                </Button>
              </div>
            </>
          )}
          {operation === "expand" && (
            <>
              <ToolField label={t("aiEdit.ratio")} aside={`${width} × ${height}`}>
                <div className="grid gap-1.5">
                  {[
                    ["original" as const],
                    EXPAND_RATIO_OPTIONS.filter((r) => r !== "original"),
                  ].map((group) => (
                    <ToolChoices
                      key={group[0]}
                      value={ratio}
                      onChange={setRatio}
                      options={group.map((value) => ({
                        value,
                        label: value === "original" ? t("aiEdit.original") : value,
                      }))}
                    />
                  ))}
                </div>
              </ToolField>
              <ToolField label={t("aiEdit.scale")}>
                <ToolChoices
                  max={4}
                  value={scale}
                  onChange={setScale}
                  options={EXPAND_SCALE_OPTIONS.map((value) => ({ value, label: `${value}×` }))}
                />
              </ToolField>
            </>
          )}
          {sections.map((section) => (
            <ToolField key={section.id} label={section.label}>
              <ToolChoices
                value={upscale}
                onChange={setUpscale}
                options={section.options.map((item) => ({
                  value: item.value,
                  label: item.label.split(" · ").at(-1) ?? item.label,
                  disabled: item.disabled,
                  title: item.disabledReason ?? item.description,
                }))}
              />
            </ToolField>
          ))}
          {(operation === "repaint" || operation === "expand") && (
            <ToolField label={t("aiEdit.prompt")} htmlFor={promptId}>
              <Textarea
                id={promptId}
                className={toolTextareaClass}
                maxLength={operation === "expand" ? 2000 : MAX_NODE_FLOW_PROMPT_LENGTH}
                placeholder={t(`aiEdit.${operation}Prompt`)}
                value={prompts[operation]}
                onChange={(event) => setPrompts({ ...prompts, [operation]: event.target.value })}
              />
            </ToolField>
          )}
        </fieldset>
      )}
    </MediaToolDialog>
  );
}
