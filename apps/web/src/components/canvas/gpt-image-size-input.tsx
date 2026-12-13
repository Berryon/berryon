import { Link, LinkBreak } from "@phosphor-icons/react";
import type { AspectRatio } from "@repo/shared";
import {
  validateGifAnimationBudget,
  validateGifFrameDimensions,
  validateGptImage2Dimensions,
} from "@repo/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { isComposingKey } from "@/lib/ime-keyboard";
import { AspectRatioIcon } from "./aspect-ratio-icon";
import {
  GPT2_PRESETS,
  type GptPresetLabel,
  isGptPresetActive,
  scaleLockedHeight,
  scaleLockedWidth,
  tryCommitDimension,
} from "./gpt-image-size-input-utils";

export interface GptImageSizeInputProps {
  width: number;
  height: number;
  isAuto: boolean;
  animatedGif?: boolean;
  frameCount?: number;
  onChange: (width: number, height: number) => void;
  onAutoChange: () => void;
  onPresetChange: (ratio: AspectRatio) => void;
}

export function GptImageSizeInput({
  width,
  height,
  isAuto,
  animatedGif = false,
  frameCount,
  onChange,
  onAutoChange,
  onPresetChange,
}: GptImageSizeInputProps) {
  const { t } = useTranslation("canvas");
  const [locked, setLocked] = useState(false);
  const [selectedPresetLabel, setSelectedPresetLabel] = useState<GptPresetLabel | null>(null);
  // Local string state lets the user type freely without flooding the store
  // with invalid intermediate values like "" or "0" or "16384".
  const [widthRaw, setWidthRaw] = useState(String(width));
  const [heightRaw, setHeightRaw] = useState(String(height));

  // Re-sync local state when committed props change (preset click, parent reset).
  useEffect(() => {
    setWidthRaw(String(width));
  }, [width]);
  useEffect(() => {
    setHeightRaw(String(height));
  }, [height]);

  const widthDraft = tryCommitDimension({ raw: widthRaw });
  const heightDraft = tryCommitDimension({ raw: heightRaw });
  let err: string | null = null;
  if (!isAuto) {
    if (widthDraft.ok && heightDraft.ok) {
      err = animatedGif
        ? (validateGifFrameDimensions(widthDraft.value, heightDraft.value) ??
          validateGifAnimationBudget({
            frameCount: frameCount ?? 16,
            height: heightDraft.value,
            width: widthDraft.value,
          }))
        : validateGptImage2Dimensions(widthDraft.value, heightDraft.value);
    } else {
      err = "errors.gptImage2.integer";
    }
  }

  function commitWidth() {
    if (isAuto) return;
    const result = widthDraft;
    if (!result.ok) return;
    if (locked) {
      setSelectedPresetLabel(null);
      onChange(
        result.value,
        scaleLockedHeight({ currentWidth: width, currentHeight: height, newWidth: result.value }),
      );
    } else {
      setSelectedPresetLabel(null);
      onChange(result.value, height);
    }
  }

  function commitHeight() {
    if (isAuto) return;
    const result = heightDraft;
    if (!result.ok) return;
    if (locked) {
      setSelectedPresetLabel(null);
      onChange(
        scaleLockedWidth({ currentWidth: width, currentHeight: height, newHeight: result.value }),
        result.value,
      );
    } else {
      setSelectedPresetLabel(null);
      onChange(width, result.value);
    }
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center gap-2">
        <label className="flex-1 text-xs">
          <span className="sr-only">{t("settings.width")}</span>
          <div className="flex items-center gap-1 rounded-[7px] border border-border/80 bg-background px-2 py-1.5">
            <span className="text-[11px] text-muted-foreground">W</span>
            <input
              type="number"
              aria-label={t("settings.width")}
              value={widthRaw}
              disabled={isAuto}
              onChange={(e) => setWidthRaw(e.target.value)}
              onBlur={commitWidth}
              onKeyDown={(e) => {
                if (!isComposingKey(e.nativeEvent) && e.key === "Enter") {
                  e.preventDefault();
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className="w-full bg-transparent text-xs outline-hidden disabled:cursor-not-allowed disabled:text-muted-foreground/70"
            />
          </div>
        </label>
        <button
          type="button"
          disabled={isAuto}
          onClick={() => setLocked((v) => !v)}
          aria-pressed={locked}
          aria-label={t("settings.lockRatio")}
          title={t("settings.lockRatio")}
          className={`rounded-[6px] border border-border/80 p-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            locked
              ? "bg-background/95 text-foreground"
              : "bg-background text-muted-foreground hover:bg-accent/80 hover:text-foreground"
          }`}
        >
          {locked ? <Link size={14} /> : <LinkBreak size={14} />}
        </button>
        <label className="flex-1 text-xs">
          <span className="sr-only">{t("settings.height")}</span>
          <div className="flex items-center gap-1 rounded-[7px] border border-border/80 bg-background px-2 py-1.5">
            <span className="text-[11px] text-muted-foreground">H</span>
            <input
              type="number"
              aria-label={t("settings.height")}
              value={heightRaw}
              disabled={isAuto}
              onChange={(e) => setHeightRaw(e.target.value)}
              onBlur={commitHeight}
              onKeyDown={(e) => {
                if (!isComposingKey(e.nativeEvent) && e.key === "Enter") {
                  e.preventDefault();
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className="w-full bg-transparent text-xs outline-hidden disabled:cursor-not-allowed disabled:text-muted-foreground/70"
            />
          </div>
        </label>
      </div>

      {err && <p className="text-[11px] text-destructive">{t(err)}</p>}

      <div className="grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setSelectedPresetLabel(null);
            onAutoChange();
          }}
          className={`flex flex-col items-center justify-center gap-1 rounded-[7px] border px-1 py-2 transition-colors ${
            isAuto
              ? "border-border bg-background/95 text-foreground"
              : "border-border/80 bg-background/80 text-muted-foreground hover:border-border hover:bg-accent/85 hover:text-foreground"
          }`}
        >
          <span className="flex h-6 items-center text-[10px] font-medium leading-none">
            {t("settings.auto")}
          </span>
        </button>
        {GPT2_PRESETS.map((p) => {
          const active = isGptPresetActive(selectedPresetLabel, p.label);
          return (
            <button
              type="button"
              key={p.label}
              onClick={() => {
                setSelectedPresetLabel(p.label);
                onPresetChange(p.ratio);
                onChange(p.width, p.height);
              }}
              className={`flex flex-col items-center gap-1 rounded-[7px] border px-1 py-2 transition-colors ${
                active
                  ? "border-border bg-background/95 text-foreground"
                  : "border-border/80 bg-background/80 text-muted-foreground hover:border-border hover:bg-accent/85 hover:text-foreground"
              }`}
            >
              <AspectRatioIcon ratio={p.ratio} size={24} active={active} />
              <span className="text-[10px] font-medium leading-none">{p.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
