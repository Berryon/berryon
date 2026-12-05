import { WarningCircle } from "@phosphor-icons/react";
import { type FormEvent, type ReactElement, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  applyAspectRatio,
  formatImageSize,
  getAspectLockedSize,
  parseImageSizeField,
  validateImageSize,
} from "@/lib/image-resize-utils";
import {
  NODE_FLOW_IMAGE_EDIT_MAX_SIZE,
  NODE_FLOW_IMAGE_EDIT_MIN_SIZE,
  type NodeFlowImageEditSize,
  type NodeFlowImageEditSource,
  type NodeFlowResizeDialogProps,
} from "@/lib/node-flow-image-edit-types";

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
  const validationId = `${baseId}-validation`;
  const [widthInput, setWidthInput] = useState(() => String(source.width));
  const [heightInput, setHeightInput] = useState(() => String(source.height));
  const [locked, setLocked] = useState(true);
  const [pending, setPending] = useState(false);
  const [failedSize, setFailedSize] = useState<NodeFlowImageEditSize | null>(null);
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
    setFailedSize(null);
    try {
      await onConfirm(size);
    } catch {
      setFailedSize({ ...size });
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pendingRef.current || !validation.ok) return;
    void submitSize(validation.size);
  };

  const requestClose = () => {
    if (pendingRef.current) return;
    onOpenChange(false);
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("imageTools.resizeTitle")}</DialogTitle>
          <DialogDescription>{t("imageTools.resizeHint")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <p className="text-xs text-muted-foreground">
            {formatImageSize({ width: source.width, height: source.height })}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor={widthId}>{t("imageTools.width")}</Label>
              <Input
                id={widthId}
                type="number"
                inputMode="numeric"
                min={NODE_FLOW_IMAGE_EDIT_MIN_SIZE}
                max={NODE_FLOW_IMAGE_EDIT_MAX_SIZE}
                step={1}
                value={widthInput}
                disabled={pending}
                aria-invalid={widthIssue ? true : undefined}
                aria-describedby={!validation.ok ? validationId : undefined}
                onChange={(event) => changeWidth(event.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={heightId}>{t("imageTools.height")}</Label>
              <Input
                id={heightId}
                type="number"
                inputMode="numeric"
                min={NODE_FLOW_IMAGE_EDIT_MIN_SIZE}
                max={NODE_FLOW_IMAGE_EDIT_MAX_SIZE}
                step={1}
                value={heightInput}
                disabled={pending}
                aria-invalid={heightIssue ? true : undefined}
                aria-describedby={!validation.ok ? validationId : undefined}
                onChange={(event) => changeHeight(event.target.value)}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Switch id={lockId} checked={locked} disabled={pending} onCheckedChange={changeLock} />
            <Label htmlFor={lockId}>{t("imageTools.lockAspect")}</Label>
          </div>
          {!validation.ok && (
            <p id={validationId} role="alert" className="text-sm text-destructive">
              {t("imageTools.invalidSize", {
                min: NODE_FLOW_IMAGE_EDIT_MIN_SIZE,
                max: NODE_FLOW_IMAGE_EDIT_MAX_SIZE,
              })}
            </p>
          )}
          {failedSize && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 text-sm text-destructive"
            >
              <WarningCircle className="h-4 w-4 shrink-0" aria-hidden />
              <span>{t("imageTools.resizeFailed")}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => void submitSize(failedSize)}
              >
                {t("imageTools.retry")}
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={requestClose}>
              {t("imageTools.cancel")}
            </Button>
            <Button type="submit" disabled={pending || !validation.ok} aria-busy={pending}>
              {pending ? t("imageTools.processing") : t("imageTools.apply")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
