import { ArrowClockwise, ArrowsLeftRight, Image as ImageIcon, X } from "@phosphor-icons/react";
import { type ClipboardEvent, type DragEvent, useId, useRef, useState } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import type { PublicMediaUiCopy } from "./public-media-copy";

export type PublicFrameSlotState = {
  previewUrl: string | null;
  uploading?: boolean;
};

type Props = {
  accept?: string;
  copy: PublicMediaUiCopy;
  disabled?: boolean;
  error?: string | null;
  firstFrame: PublicFrameSlotState;
  firstFrameLabel: string;
  lastFrame: PublicFrameSlotState;
  lastFrameLabel: string;
  onFirstFrameFile: (file: File) => void;
  onFirstFrameRemove: () => void;
  onLastFrameFile: (file: File) => void;
  onLastFrameRemove: () => void;
  onSwap?: () => void;
  testId?: string;
};

const DEFAULT_ACCEPT = "image/png,image/jpeg,image/webp";

/**
 * Shared Start / End keyframe picker used by public video generators.
 * Supports drag-and-drop per slot, clipboard paste, instant thumbnail previews,
 * per-slot uploading overlays, quick replace/remove actions, and one-click frame swap.
 */
export function PublicFramePairPicker({
  accept = DEFAULT_ACCEPT,
  copy,
  disabled = false,
  error,
  firstFrame,
  firstFrameLabel,
  lastFrame,
  lastFrameLabel,
  onFirstFrameFile,
  onFirstFrameRemove,
  onLastFrameFile,
  onLastFrameRemove,
  onSwap,
  testId = "public-frame-pair",
}: Props) {
  const baseId = useId();
  const canSwap =
    Boolean(onSwap) &&
    !disabled &&
    !firstFrame.uploading &&
    !lastFrame.uploading &&
    (Boolean(firstFrame.previewUrl) || Boolean(lastFrame.previewUrl));

  function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    if (disabled) return;
    const files = Array.from(event.clipboardData?.files ?? []).filter((file) =>
      file.type.startsWith("image/"),
    );
    if (files.length === 0) return;
    event.preventDefault();
    if (!firstFrame.previewUrl) {
      onFirstFrameFile(files[0]);
      if (files[1] && !lastFrame.previewUrl) onLastFrameFile(files[1]);
      return;
    }
    if (!lastFrame.previewUrl) {
      onLastFrameFile(files[0]);
      return;
    }
    onFirstFrameFile(files[0]);
  }

  return (
    <div className="mt-4 grid gap-2" data-testid={testId} onPaste={handlePaste}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-foreground">{firstFrameLabel}</span>
        <span className="text-muted-foreground">{copy.pasteSupported}</span>
      </div>
      <div className="relative grid grid-cols-2 gap-2.5">
        <FrameSlotCard
          accept={accept}
          copy={copy}
          disabled={disabled}
          inputId={`${baseId}-first`}
          label={firstFrameLabel}
          onFile={onFirstFrameFile}
          onRemove={onFirstFrameRemove}
          optional={false}
          slot={firstFrame}
          slotTestId={`${testId}-first`}
        />
        <FrameSlotCard
          accept={accept}
          copy={copy}
          disabled={disabled}
          inputId={`${baseId}-last`}
          label={lastFrameLabel}
          onFile={onLastFrameFile}
          onRemove={onLastFrameRemove}
          optional
          slot={lastFrame}
          slotTestId={`${testId}-last`}
        />
        {onSwap ? (
          <button
            aria-label={copy.swapFrames}
            className="absolute top-1/2 left-1/2 z-10 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-sm transition-all hover:scale-105 hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
            data-testid={`${testId}-swap`}
            disabled={!canSwap}
            onClick={onSwap}
            title={copy.swapFrames}
            type="button"
          >
            <ArrowsLeftRight className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      {error ? (
        <p className="text-destructive text-xs leading-5" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function FrameSlotCard({
  accept,
  copy,
  disabled,
  inputId,
  label,
  onFile,
  onRemove,
  optional,
  slot,
  slotTestId,
}: {
  accept: string;
  copy: PublicMediaUiCopy;
  disabled: boolean;
  inputId: string;
  label: string;
  onFile: (file: File) => void;
  onRemove: () => void;
  optional: boolean;
  slot: PublicFrameSlotState;
  slotTestId: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const isBusy = Boolean(slot.uploading);
  const isDisabled = disabled || isBusy;

  function pickFile() {
    if (isDisabled) return;
    inputRef.current?.click();
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (isDisabled) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    if (!dragging) setDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDragging(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (isDisabled) return;
    const file = Array.from(event.dataTransfer.files ?? []).find((entry) =>
      entry.type.startsWith("image/"),
    );
    if (file) onFile(file);
  }

  let borderClass =
    "border-dashed border-border/90 bg-muted/25 hover:border-foreground/35 hover:bg-muted/45";
  if (dragging) borderClass = "border-primary bg-primary/8 ring-2 ring-primary/20";
  else if (slot.previewUrl) borderClass = "border-border/80 bg-muted/30";

  return (
    <section
      aria-label={label}
      className={`group relative aspect-[4/3] overflow-hidden rounded-xl border transition-all ${borderClass} ${
        isDisabled ? "opacity-75" : ""
      }`}
      data-testid={slotTestId}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <input
        accept={accept}
        aria-label={label}
        className="sr-only"
        disabled={isDisabled}
        id={inputId}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) onFile(file);
        }}
        ref={inputRef}
        type="file"
      />
      {slot.previewUrl ? (
        <>
          <CdnImage alt={label} className="h-full w-full object-cover" src={slot.previewUrl} />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-black/60 via-black/25 to-transparent" />
          <span className="pointer-events-none absolute top-2 left-2 max-w-[60%] truncate rounded-md bg-black/55 px-1.5 py-0.5 font-medium text-[11px] text-white backdrop-blur-xs">
            {label}
          </span>
          {!isBusy ? (
            <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
              <button
                aria-label={`${copy.replace} ${label}`}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs transition-colors hover:bg-black/80 disabled:opacity-40"
                disabled={disabled}
                onClick={pickFile}
                title={copy.replace}
                type="button"
              >
                <ArrowClockwise className="h-3.5 w-3.5" />
              </button>
              <button
                aria-label={`${copy.remove} ${label}`}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs transition-colors hover:bg-destructive disabled:opacity-40"
                disabled={disabled}
                onClick={onRemove}
                title={copy.remove}
                type="button"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <button
          className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-2.5 text-center disabled:cursor-not-allowed"
          disabled={isDisabled}
          onClick={pickFile}
          type="button"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-background/90 text-muted-foreground shadow-xs">
            <ImageIcon className="h-4 w-4" />
          </span>
          <span className="line-clamp-1 font-medium text-foreground text-xs">{label}</span>
          <span className="text-[11px] text-muted-foreground">
            {optional ? copy.optional : copy.dropOrClick}
          </span>
        </button>
      )}
      {isBusy ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-background/75 text-foreground backdrop-blur-[2px]">
          <BerryonLoader size="inline" />
          <span className="font-medium text-[11px]">{copy.uploading}</span>
        </div>
      ) : null}
    </section>
  );
}
