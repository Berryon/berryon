import { type ReactElement, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  applyAspectRatio,
  getAspectLockedSize,
  parseImageSizeField,
  validateImageSize,
} from "@/lib/image-resize-utils";
import { isComposingKey } from "@/lib/ime-keyboard";
import {
  NODE_FLOW_IMAGE_EDIT_MAX_SIZE,
  NODE_FLOW_IMAGE_EDIT_MIN_SIZE,
  type NodeFlowImageEditSize,
  type NodeFlowImageEditSource,
  type NodeFlowResizeDialogProps,
} from "@/lib/node-flow-image-edit-types";
import { MediaToolDialog, ToolField } from "./media-tool-dialog";

/**
 * Local resize dialog for /flows image nodes. It only owns width/height input state:
 * the parent produces the derivative, uploads it and closes the dialog on success.
 */
export function NodeFlowResizeDialog(props: NodeFlowResizeDialogProps): ReactElement | null {
  if (!props.open || !props.source) return null;
  return (
    <ResizeDialogBody
      key={`${props.source.nodeId}:${props.source.width}x${props.source.height}`}
      source={props.source}
      onOpenChange={props.onOpenChange}
      onConfirm={props.onConfirm}
    />
  );
}

function ResizeDialogBody({
  source,
  onOpenChange,
  onConfirm,
}: {
  source: NodeFlowImageEditSource;
  onOpenChange: (open: boolean) => void;
  onConfirm: (size: NodeFlowImageEditSize) => Promise<void>;
}) {
  const { t } = useTranslation("nodeFlow");
  const baseId = useId();
  const widthId = `${baseId}-width`;
  const heightId = `${baseId}-height`;
  const lockId = `${baseId}-lock`;
  const [widthInput, setWidthInput] = useState(() => String(source.width));
  const [heightInput, setHeightInput] = useState(() => String(source.height));
  const [locked, setLocked] = useState(true);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const pendingRef = useRef(false);
  const validation = validateImageSize(widthInput, heightInput);
  const widthIssue = validation.ok ? null : (validation.issues.width ?? null);
  const heightIssue = validation.ok ? null : (validation.issues.height ?? null);

  const changeWidth = (value: string) => {
    setWidthInput(value);
    if (!locked) return;
    const parsed = parseImageSizeField(value);
    if (parsed === null) return;
    setHeightInput(String(applyAspectRatio(source, "width", parsed).height));
  };

  const changeHeight = (value: string) => {
    setHeightInput(value);
    if (!locked) return;
    const parsed = parseImageSizeField(value);
    if (parsed === null) return;
    setWidthInput(String(applyAspectRatio(source, "height", parsed).width));
  };

  const changeLock = (next: boolean) => {
    setLocked(next);
    if (!next) return;
    const nextSize = getAspectLockedSize(source, {
      width: parseImageSizeField(widthInput),
      height: parseImageSizeField(heightInput),
    });
    setWidthInput(String(nextSize.width));
    setHeightInput(String(nextSize.height));
  };

  const submitSize = async (size: NodeFlowImageEditSize) => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setFailed(false);
    try {
      await onConfirm(size);
    } catch {
      setFailed(true);
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  const submit = () => {
    if (!pendingRef.current && validation.ok) void submitSize(validation.size);
  };

  const requestClose = () => {
    if (pendingRef.current) return;
    onOpenChange(false);
  };

  const fields = [
    {
      id: widthId,
      label: t("imageTools.width"),
      value: widthInput,
      issue: widthIssue,
      change: changeWidth,
    },
    {
      id: heightId,
      label: t("imageTools.height"),
      value: heightInput,
      issue: heightIssue,
      change: changeHeight,
    },
  ];
  let error: string | null = null;
  if (!validation.ok)
    error = t("imageTools.invalidSize", {
      min: NODE_FLOW_IMAGE_EDIT_MIN_SIZE,
      max: NODE_FLOW_IMAGE_EDIT_MAX_SIZE,
    });
  else if (failed) error = t("imageTools.resizeFailed");

  return (
    <MediaToolDialog
      nodeId={source.nodeId}
      title={t("imageTools.resizeTitle")}
      busy={pending}
      closable={!pending}
      onClose={requestClose}
      error={error}
      submit={{
        label: t("imageTools.apply"),
        disabled: pending || !validation.ok,
        onSubmit: submit,
      }}
      preview={
        <CdnImage
          src={source.url}
          alt={source.title}
          draggable={false}
          className="max-h-[min(56dvh,520px)] max-w-full object-contain max-sm:max-h-[26dvh]"
        />
      }
    >
      <div className="grid grid-cols-2 gap-2">
        {fields.map((field) => (
          <ToolField key={field.id} label={field.label} htmlFor={field.id}>
            <Input
              id={field.id}
              className="h-9 text-sm tabular-nums"
              type="number"
              inputMode="numeric"
              min={NODE_FLOW_IMAGE_EDIT_MIN_SIZE}
              max={NODE_FLOW_IMAGE_EDIT_MAX_SIZE}
              step={1}
              value={field.value}
              disabled={pending}
              aria-invalid={field.issue ? true : undefined}
              onChange={(event) => field.change(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || isComposingKey(event.nativeEvent)) return;
                event.preventDefault();
                submit();
              }}
            />
          </ToolField>
        ))}
      </div>
      <label
        htmlFor={lockId}
        className="flex items-center justify-between gap-3 text-xs font-medium"
      >
        {t("imageTools.lockAspect")}
        <Switch id={lockId} checked={locked} disabled={pending} onCheckedChange={changeLock} />
      </label>
    </MediaToolDialog>
  );
}
