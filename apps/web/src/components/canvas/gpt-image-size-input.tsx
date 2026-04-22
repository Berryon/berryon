import { Link, LinkBreak } from "@phosphor-icons/react";
import { validateGptImage2Dimensions } from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AspectRatioIcon } from "./aspect-ratio-icon";
import { GPT2_PRESETS, scaleLockedHeight, scaleLockedWidth } from "./gpt-image-size-input-utils";

export interface GptImageSizeInputProps {
  width: number;
  height: number;
  onChange: (width: number, height: number) => void;
}

export function GptImageSizeInput({ width, height, onChange }: GptImageSizeInputProps) {
  const { t } = useTranslation("canvas");
  const [locked, setLocked] = useState(false);
  const err = validateGptImage2Dimensions(width, height);

  function handleWidthChange(next: number) {
    if (!Number.isFinite(next)) return;
    if (locked) {
      onChange(
        next,
        scaleLockedHeight({ currentWidth: width, currentHeight: height, newWidth: next }),
      );
    } else {
      onChange(next, height);
    }
  }

  function handleHeightChange(next: number) {
    if (!Number.isFinite(next)) return;
    if (locked) {
      onChange(
        scaleLockedWidth({ currentWidth: width, currentHeight: height, newHeight: next }),
        next,
      );
    } else {
      onChange(width, next);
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
              value={width}
              onChange={(e) => handleWidthChange(Number(e.target.value))}
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
        </label>
        <button
          type="button"
          onClick={() => setLocked((v) => !v)}
          aria-label={t("settings.lockRatio")}
          title={t("settings.lockRatio")}
          className="rounded-[6px] border border-border/80 bg-background p-1.5 hover:bg-accent/80"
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
              value={height}
              onChange={(e) => handleHeightChange(Number(e.target.value))}
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
        </label>
      </div>

      {err && <p className="text-[11px] text-destructive">{t(err)}</p>}

      <div className="grid grid-cols-4 gap-1.5">
        {GPT2_PRESETS.map((p) => {
          const active = width === p.width && height === p.height;
          return (
            <button
              type="button"
              key={p.label}
              onClick={() => onChange(p.width, p.height)}
              className={`flex flex-col items-center gap-1 rounded-[7px] border px-1 py-2 transition-colors ${
                active
                  ? "border-border bg-background/95 text-foreground"
                  : "border-border/80 bg-background/80 text-muted-foreground hover:border-border hover:bg-accent/85 hover:text-foreground"
              }`}
            >
              <AspectRatioIcon ratio={p.label} size={24} active={active} />
              <span className="text-[10px] font-medium leading-none">{p.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
