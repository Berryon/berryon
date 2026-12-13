import { CaretDownIcon, CheckIcon, PaperPlaneTiltIcon, TrashIcon } from "@phosphor-icons/react";
import type { RecognizePointCandidate } from "@repo/shared";
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { stopEventPropagation } from "tldraw";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Shimmer } from "@/components/ui/shimmer";
import { isComposingKey } from "@/lib/ime-keyboard";
import { cn } from "@/lib/utils";
import { type ComposerPinAttrs, useComposerPins } from "@/stores/use-composer-pins";
import { cancelPinRecognition, renderCandidateThumb } from "./touch-edit-recognition";

const EMPTY_CANDIDATES: RecognizePointCandidate[] = [];

interface ImagePinPopoverProps {
  pin: ComposerPinAttrs;
}

export function ImagePinPopover({ pin }: ImagePinPopoverProps) {
  const { t } = useTranslation("canvas");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const detecting = useComposerPins((state) => Boolean(state.detectingByPinId[pin.pinId]));
  const candidates = useComposerPins(
    (state) => state.candidatesByPinId[pin.pinId] ?? EMPTY_CANDIDATES,
  );
  const canSubmit = useComposerPins((state) => Boolean(state.commands?.submit));

  const [pickerOpen, setPickerOpen] = useState(false);
  const [customObject, setCustomObject] = useState(pin.objectLabel ?? "");
  const [thumbs, setThumbs] = useState<Record<number, string>>({});

  useEffect(() => {
    textareaRef.current?.focus({ preventScroll: true });
    const el = textareaRef.current;
    if (el && el.value.length > 0) {
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, []);

  useEffect(() => {
    setCustomObject(pin.objectLabel ?? "");
  }, [pin.objectLabel]);

  const noteValue = pin.note;
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(112, Math.max(24, noteValue.length >= 0 ? el.scrollHeight : 24))}px`;
  }, [noteValue]);

  useEffect(() => {
    if (!pickerOpen || !pin.imageUrl || candidates.length === 0) return;
    let cancelled = false;
    void Promise.all(
      candidates.map(async (candidate, index) => {
        const thumb = await renderCandidateThumb(pin.imageUrl, candidate.bbox);
        return [index, thumb] as const;
      }),
    ).then((entries) => {
      if (cancelled) return;
      const next: Record<number, string> = {};
      for (const [index, url] of entries) {
        if (url) next[index] = url;
      }
      setThumbs(next);
    });
    return () => {
      cancelled = true;
    };
  }, [candidates, pickerOpen, pin.imageUrl]);

  const close = () => useComposerPins.getState().setEditingPin(null);

  const commitCustomObject = () => {
    const trimmed = customObject.trim().slice(0, 80);
    if (trimmed !== (pin.objectLabel ?? "")) {
      useComposerPins.getState().commands?.update(pin.pinId, { objectLabel: trimmed });
    }
  };

  const handleSend = () => {
    const store = useComposerPins.getState();
    store.setEditingPin(null);
    store.setPinMode(null);
    store.commands?.submit?.();
  };

  const handleRemove = () => {
    cancelPinRecognition(pin.pinId);
    useComposerPins.getState().commands?.remove(pin.pinId);
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    event.stopPropagation();
    if (isComposingKey(event.nativeEvent)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      if (pin.note.trim() && canSubmit) handleSend();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      close();
    }
  };

  const objectLabel = pin.objectLabel?.trim() ?? "";
  const hasNote = pin.note.trim().length > 0;
  const triggerText = objectLabel
    ? objectLabel
    : detecting
      ? t("chat.pins.detecting")
      : candidates.length > 0
        ? t("chat.pins.objectMarked")
        : t("chat.pins.noObjectDetected");

  return (
    <div
      data-image-pin-note={pin.number}
      className="touch-pin-popover-in pointer-events-auto absolute -top-2 left-[40px] z-40 flex w-[276px] flex-col gap-2 rounded-2xl border border-border/80 bg-popover/96 p-2.5 shadow-[0_18px_44px_rgba(0,0,0,0.48)] backdrop-blur-xl"
      style={{ overscrollBehavior: "contain" }}
      onPointerDown={stopEventPropagation}
      onPointerUp={stopEventPropagation}
      onWheel={(event) => {
        if (Math.abs(event.deltaX) > 0) event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={detecting && !objectLabel}
              className="inline-flex h-6 max-w-[208px] cursor-pointer items-center gap-1 rounded-lg border border-border/80 bg-background/80 px-2 text-xs font-medium text-foreground transition-colors hover:bg-accent/70 disabled:cursor-default"
            >
              {detecting && !objectLabel ? (
                <Shimmer className="truncate text-xs">{triggerText}</Shimmer>
              ) : (
                <span
                  className={cn(
                    "truncate",
                    !objectLabel && candidates.length === 0 && "text-muted-foreground",
                  )}
                >
                  {triggerText}
                </span>
              )}
              {!detecting ? (
                <CaretDownIcon
                  className={cn(
                    "h-3 w-3 shrink-0 text-muted-foreground transition-transform duration-150",
                    pickerOpen && "rotate-180",
                  )}
                />
              ) : null}
            </button>
          </PopoverTrigger>
          <PopoverContent
            side="top"
            align="start"
            sideOffset={6}
            style={{ zIndex: 400 }}
            className="w-[216px] rounded-xl border border-border/80 bg-popover/98 p-1.5 shadow-xl backdrop-blur-xl"
            onPointerDown={(event) => event.stopPropagation()}
            onWheel={(event) => {
              if (Math.abs(event.deltaX) > 0) event.preventDefault();
              event.stopPropagation();
            }}
          >
            <div className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
              {t("chat.pins.objectMarked")}
            </div>
            {candidates.length > 0 ? (
              <div className="max-h-[160px] space-y-0.5 overflow-y-auto">
                {candidates.map((candidate, index) => {
                  const selected = objectLabel === candidate.label;
                  const thumb = thumbs[index];
                  return (
                    <button
                      key={candidate.label}
                      type="button"
                      onClick={() => {
                        useComposerPins.getState().commands?.update(pin.pinId, {
                          objectLabel: candidate.label,
                          ...(candidate.bbox
                            ? {
                                area: {
                                  x1: candidate.bbox.x,
                                  y1: candidate.bbox.y,
                                  x2: Math.min(1, candidate.bbox.x + candidate.bbox.width),
                                  y2: Math.min(1, candidate.bbox.y + candidate.bbox.height),
                                },
                              }
                            : {}),
                        });
                        setPickerOpen(false);
                      }}
                      className="flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-xs text-foreground transition-colors hover:bg-accent"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt=""
                          className="h-5 w-5 shrink-0 rounded-[5px] object-cover"
                        />
                      ) : (
                        <span className="h-5 w-5 shrink-0 rounded-[5px] bg-muted" />
                      )}
                      <span className="min-w-0 flex-1 truncate">{candidate.label}</span>
                      {selected ? (
                        <CheckIcon className="h-3.5 w-3.5 shrink-0 text-primary" weight="bold" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
            <div className="mt-1 p-1">
              <input
                value={customObject}
                maxLength={80}
                placeholder={t("chat.pins.enterOwnObject")}
                className="h-7 w-full rounded-lg border border-border/70 bg-background px-2 text-xs text-foreground outline-hidden placeholder:text-muted-foreground focus:border-primary/60"
                onChange={(event) => setCustomObject(event.target.value)}
                onBlur={commitCustomObject}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (isComposingKey(event.nativeEvent)) return;
                  if (event.key === "Enter") {
                    event.preventDefault();
                    commitCustomObject();
                    setPickerOpen(false);
                  }
                }}
              />
            </div>
          </PopoverContent>
        </Popover>

        <button
          type="button"
          className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          aria-label={t("chat.pins.remove", { number: pin.number })}
          onClick={handleRemove}
        >
          <TrashIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      <textarea
        ref={textareaRef}
        rows={1}
        value={pin.note}
        maxLength={500}
        placeholder={t("chat.pins.notePlaceholder")}
        aria-label={t("chat.pins.noteLabel", { number: pin.number })}
        className="w-full resize-none rounded-lg bg-background/60 px-2.5 py-1.5 text-[13px] leading-5 text-foreground outline-hidden placeholder:text-muted-foreground focus:ring-1 focus:ring-ring/50"
        onChange={(event) =>
          useComposerPins.getState().commands?.update(pin.pinId, { note: event.target.value })
        }
        onKeyDown={handleTextareaKeyDown}
      />

      <div className="flex items-center justify-end gap-1.5">
        {canSubmit ? (
          <button
            type="button"
            disabled={!hasNote}
            onClick={handleSend}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-border/80 bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            <PaperPlaneTiltIcon className="h-3 w-3" weight="fill" />
            {t("chat.pins.sendNow")}
          </button>
        ) : null}
        <button
          type="button"
          onClick={close}
          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <CheckIcon className="h-3 w-3" weight="bold" />
          {hasNote ? t("chat.pins.addToChat") : t("chat.pins.done")}
        </button>
      </div>
    </div>
  );
}
