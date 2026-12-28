import { useState } from "react";
import { useTranslation } from "react-i18next";
import { hexToHsv, hsvToHex, normalizeHexColor } from "@/lib/canvas-color-utils";
import { isComposingKey } from "@/lib/ime-keyboard";
import { cn } from "@/lib/utils";
import {
  CANVAS_BACKGROUND_THEMES,
  CUSTOM_CANVAS_BACKGROUND_ID,
  useCanvasBackgroundTheme,
} from "./canvas-background-themes";

function SaturationValueSurface({
  hue,
  saturation,
  value,
  label,
  onChange,
}: {
  hue: number;
  saturation: number;
  value: number;
  label: string;
  onChange: (saturation: number, value: number) => void;
}) {
  const pick = (element: HTMLElement, clientX: number, clientY: number) => {
    const rect = element.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * 100;
    const v = (1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))) * 100;
    onChange(s, v);
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(saturation)}
      aria-valuetext={`${Math.round(saturation)}%, ${Math.round(value)}%`}
      className="relative h-28 w-full cursor-crosshair touch-none rounded-[8px] border border-border/70 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
      style={{
        backgroundColor: `hsl(${hue} 100% 50%)`,
        backgroundImage:
          "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
      }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        pick(event.currentTarget, event.clientX, event.clientY);
      }}
      onPointerMove={(event) => {
        if (event.buttons !== 1) return;
        pick(event.currentTarget, event.clientX, event.clientY);
      }}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 10 : 2;
        const moves: Record<string, [number, number]> = {
          ArrowLeft: [-step, 0],
          ArrowRight: [step, 0],
          ArrowUp: [0, step],
          ArrowDown: [0, -step],
        };
        const move = moves[event.key];
        if (!move) return;
        event.preventDefault();
        event.stopPropagation();
        onChange(
          Math.max(0, Math.min(100, saturation + move[0])),
          Math.max(0, Math.min(100, value + move[1])),
        );
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
        style={{ left: `${saturation}%`, bottom: `${value}%` }}
      />
    </div>
  );
}

export function CanvasBackgroundPicker() {
  const { t } = useTranslation("canvas");
  const { themeId, customHex, setThemeId, setCustomHex } = useCanvasBackgroundTheme();
  const [hsv, setHsv] = useState(() => hexToHsv(customHex) ?? { h: 0, s: 0, v: 12 });
  const [hexDraft, setHexDraft] = useState(customHex);

  const applyHsv = (next: { h: number; s: number; v: number }) => {
    setHsv(next);
    const hex = hsvToHex(next.h, next.s, next.v);
    setHexDraft(hex);
    setCustomHex(hex);
  };

  const commitHexDraft = () => {
    const normalized = normalizeHexColor(hexDraft.startsWith("#") ? hexDraft : `#${hexDraft}`);
    if (!normalized) {
      setHexDraft(customHex);
      return;
    }
    setHexDraft(normalized);
    setHsv(hexToHsv(normalized) ?? hsv);
    setCustomHex(normalized);
  };

  return (
    <div className="w-[248px] space-y-3 rounded-[14px] border border-border/80 bg-popover/90 p-3 shadow-[0_16px_38px_rgba(0,0,0,0.28)] backdrop-blur-xl">
      <p className="text-[12px] font-medium text-foreground">
        {t("workspaceDrawers.background.title")}
      </p>
      <div>
        <p className="mb-1.5 text-[11px] text-muted-foreground">
          {t("workspaceDrawers.background.presets")}
        </p>
        <div className="flex items-center gap-1.5">
          {CANVAS_BACKGROUND_THEMES.map((theme) => {
            const active = theme.id === themeId;
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={active}
                aria-label={t(`backgroundTheme.options.${theme.id}`)}
                title={t(`backgroundTheme.options.${theme.id}`)}
                onClick={() => setThemeId(theme.id)}
                className={cn(
                  "h-8 w-8 rounded-full border transition-[box-shadow,border-color] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-foreground/60 ring-2 ring-foreground/25"
                    : "border-border/80 hover:border-foreground/30",
                )}
                style={{
                  backgroundColor: theme.background,
                  backgroundImage: `radial-gradient(circle at 2px 2px, ${theme.dot} 1px, transparent 0)`,
                  backgroundSize: "7px 7px",
                }}
              />
            );
          })}
          <button
            type="button"
            aria-pressed={themeId === CUSTOM_CANVAS_BACKGROUND_ID}
            aria-label={t("workspaceDrawers.background.custom")}
            title={t("workspaceDrawers.background.custom")}
            onClick={() => setCustomHex(customHex)}
            className={cn(
              "h-8 w-8 rounded-full border transition-[box-shadow,border-color] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
              themeId === CUSTOM_CANVAS_BACKGROUND_ID
                ? "border-foreground/60 ring-2 ring-foreground/25"
                : "border-border/80 hover:border-foreground/30",
            )}
            style={{ backgroundColor: customHex }}
          />
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-[11px] text-muted-foreground">
          {t("workspaceDrawers.background.custom")}
        </p>
        <SaturationValueSurface
          hue={hsv.h}
          saturation={hsv.s}
          value={hsv.v}
          label={t("workspaceDrawers.background.saturation")}
          onChange={(s, v) => applyHsv({ h: hsv.h, s, v })}
        />
        <input
          type="range"
          min={0}
          max={359}
          step={1}
          value={Math.round(hsv.h)}
          aria-label={t("workspaceDrawers.background.hue")}
          onChange={(event) => applyHsv({ ...hsv, h: Number(event.target.value) })}
          className="h-2.5 w-full cursor-pointer appearance-none rounded-full [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-transparent [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
          style={{
            background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
          }}
        />
        <label className="flex h-8 items-center gap-2 rounded-[8px] border border-border/70 bg-background/45 px-2">
          <span
            aria-hidden="true"
            className="h-4 w-4 shrink-0 rounded-full border border-border/70"
            style={{ backgroundColor: customHex }}
          />
          <span className="sr-only">{t("workspaceDrawers.background.hex")}</span>
          <input
            value={hexDraft}
            maxLength={7}
            spellCheck={false}
            onChange={(event) => setHexDraft(event.target.value.toUpperCase())}
            onBlur={commitHexDraft}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (!isComposingKey(event.nativeEvent) && event.key === "Enter") commitHexDraft();
            }}
            className="min-w-0 flex-1 bg-transparent font-mono text-[12px] text-foreground outline-hidden"
          />
        </label>
      </div>
    </div>
  );
}
