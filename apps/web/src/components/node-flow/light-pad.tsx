import { SunIcon } from "@phosphor-icons/react";
import { type PointerEvent, useRef } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { cn } from "@/lib/utils";
import {
  kelvinColor,
  LIGHT_DIRECTIONS,
  LIGHT_SPOTS,
  type LightDirection,
  moveLight,
  nearestLight,
} from "./light-hint";

const INSET = { x: 34, top: 22, bottom: 22 };

export function LightPad({
  image,
  value,
  temperature,
  disabled = false,
  onChange,
}: {
  image: string;
  value: LightDirection;
  temperature: number;
  disabled?: boolean;
  onChange: (value: LightDirection) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const root = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left - INSET.x) / Math.max(1, rect.width - INSET.x * 2);
    const y =
      (event.clientY - rect.top - INSET.top) / Math.max(1, rect.height - INSET.top - INSET.bottom);
    onChange(nearestLight(x, y));
  };
  const end = (event: PointerEvent) => {
    if (dragging.current === event.pointerId) dragging.current = null;
  };
  return (
    <div className="grid gap-2">
      <div
        ref={root}
        role="radiogroup"
        aria-label={t("aiEdit.direction")}
        data-light-pad
        className={cn(
          "relative h-[184px] touch-none select-none rounded-[10px] bg-muted/40 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.7)]",
          disabled ? "opacity-50" : "cursor-pointer",
        )}
        onPointerDown={(event) => {
          if (disabled || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          dragging.current = event.pointerId;
          pick(event);
        }}
        onPointerMove={(event) => {
          if (dragging.current === event.pointerId) pick(event);
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
      >
        <div className="-translate-x-1/2 -translate-y-1/2 pointer-events-none absolute top-1/2 left-1/2 h-[92px] w-[74px] overflow-hidden rounded-md bg-accent ring-1 ring-border">
          <CdnImage src={image} alt="" draggable={false} className="h-full w-full object-cover" />
        </div>
        {LIGHT_DIRECTIONS.map((key) => {
          const spot = LIGHT_SPOTS[key];
          const selected = key === value;
          return (
            // biome-ignore lint/a11y/useSemanticElements: a spatial radio cannot be a native input.
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={t(`light.${key}`)}
              title={t(`light.${key}`)}
              data-light={key}
              disabled={disabled}
              tabIndex={selected ? 0 : -1}
              className={cn(
                "-translate-x-1/2 -translate-y-1/2 absolute grid place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
                selected
                  ? "size-8 text-background shadow-md"
                  : "size-6 bg-background/70 text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
              style={{
                left: `calc(${INSET.x}px + (100% - ${INSET.x * 2}px) * ${spot.x})`,
                top: `calc(${INSET.top}px + (100% - ${INSET.top + INSET.bottom}px) * ${spot.y})`,
                ...(selected && { background: kelvinColor(temperature) }),
              }}
              onClick={(event) => {
                if (event.detail === 0) onChange(key);
              }}
              onKeyDown={(event) => {
                const next = moveLight(value, event.key);
                if (!next) return;
                event.preventDefault();
                onChange(next);
                root.current?.querySelector<HTMLElement>(`[data-light="${next}"]`)?.focus();
              }}
            >
              <SunIcon className={selected ? "size-4.5" : "size-3.5"} weight="fill" />
            </button>
          );
        })}
      </div>
      <p className="text-center text-xs font-medium" aria-live="polite">
        {t(`light.${value}`)}
      </p>
    </div>
  );
}
