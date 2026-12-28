import type { Icon } from "@phosphor-icons/react";
import type { ComponentPropsWithRef, CSSProperties } from "react";

export const zoomStable = (pixels: number) => `calc(${pixels}px * var(--canvas-inv-zoom, 1))`;

export const mediaLabelColor = (selected: boolean) =>
  selected ? "rgba(255,255,255,0.96)" : "var(--color-text-3, hsl(var(--muted-foreground)))";

export const mediaLabelRow: CSSProperties = {
  gap: zoomStable(4),
  paddingLeft: zoomStable(2),
  paddingRight: zoomStable(2),
  paddingTop: zoomStable(2),
  paddingBottom: zoomStable(4),
};

export function MediaLabelIcon({ icon: Glyph, color }: { icon: Icon; color: string }) {
  return (
    <Glyph
      className="shrink-0"
      style={{ width: zoomStable(12), height: zoomStable(12), color }}
      aria-hidden
    />
  );
}

export function MediaLabelName({
  icon,
  name,
  color,
  children,
  style,
  ...button
}: ComponentPropsWithRef<"button"> & { icon: Icon; name: string; color: string }) {
  return (
    <button
      type="button"
      className="flex min-w-0 items-center"
      style={{ ...mediaLabelRow, borderRadius: zoomStable(6), ...style }}
      {...button}
    >
      <MediaLabelIcon icon={icon} color={color} />
      {children}
      <span className="min-w-0 truncate leading-tight" style={{ fontSize: zoomStable(12), color }}>
        {name}
      </span>
    </button>
  );
}

export function MediaLabelDimensions({ value, color }: { value: string; color: string }) {
  return (
    <span
      className="shrink-0 leading-tight tabular-nums"
      data-media-label-dimensions=""
      style={{
        fontSize: zoomStable(12),
        color,
        paddingRight: zoomStable(2),
        paddingBottom: zoomStable(4),
        paddingTop: zoomStable(2),
      }}
    >
      {value}
    </span>
  );
}
