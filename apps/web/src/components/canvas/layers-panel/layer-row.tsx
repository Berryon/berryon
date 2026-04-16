/**
 * Presentational row for the layers panel. Pure — it receives stable props
 * from the panel and is wrapped in `React.memo` so unchanged rows skip
 * re-render when selection changes elsewhere.
 */

import { CdnImage } from "@/components/common/cdn-image";
import { PlayIcon } from "@phosphor-icons/react";
import { memo } from "react";
import type { TLShapeId } from "tldraw";
import type { LayerItem } from "./layer-item-utils";

export interface LayerRowProps {
  item: LayerItem;
  isActive: boolean;
  onSelect: (id: TLShapeId) => void;
  onFocus: (id: TLShapeId) => void;
  rowRef: (el: HTMLButtonElement | null) => void;
}

// `content-visibility: auto` lets off-screen rows skip paint work without
// introducing virtualization. `contain-intrinsic-size` gives the browser a
// layout hint so scrollbar math stays stable while rows are skipped.
const ROW_STYLE = {
  contentVisibility: "auto",
  containIntrinsicSize: "48px auto",
} as const;

function LayerRowImpl({ item, isActive, onSelect, onFocus, rowRef }: LayerRowProps) {
  const activeClass = isActive
    ? "bg-accent/65 text-foreground"
    : "text-foreground hover:bg-accent/65";

  return (
    <button
      type="button"
      ref={rowRef}
      onClick={() => onSelect(item.id)}
      onDoubleClick={() => onFocus(item.id)}
      title={item.name}
      className={`flex w-full items-center gap-2 rounded-[8px] px-1.5 py-1 text-left transition-colors ${activeClass}`}
      style={ROW_STYLE}
    >
      <LayerThumbnail item={item} />
      <span className="min-w-0 flex-1 truncate text-[13px] leading-[18px]">{item.name}</span>
    </button>
  );
}

function LayerThumbnail({ item }: { item: LayerItem }) {
  const frameClass =
    "relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[6px] border border-border/70 bg-muted/40";

  if (item.type === "text") {
    return (
      <div className={frameClass}>
        <span className="text-[14px] font-semibold leading-none text-muted-foreground">T</span>
      </div>
    );
  }

  const hasThumb = item.thumbnailUrl !== null;

  return (
    <div className={frameClass}>
      {hasThumb ? (
        <CdnImage
          src={item.thumbnailUrl ?? undefined}
          alt=""
          className="h-full w-full object-cover"
          draggable={false}
        />
      ) : (
        <span className="text-[10px] font-medium leading-none text-muted-foreground">
          {item.type === "video" ? "VIDEO" : "IMG"}
        </span>
      )}
      {item.type === "video" ? (
        <span className="pointer-events-none absolute bottom-0.5 right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-background/85 text-foreground">
          <PlayIcon weight="fill" className="h-2 w-2" />
        </span>
      ) : null}
    </div>
  );
}

export const LayerRow = memo(LayerRowImpl);
