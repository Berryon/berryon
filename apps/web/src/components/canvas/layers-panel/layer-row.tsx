/**
 * Presentational row for the layers panel. Pure — it receives stable props
 * from the panel and is wrapped in `React.memo` so unchanged rows skip
 * re-render when selection changes elsewhere.
 */

import { EyeIcon, EyeSlashIcon, LockIcon, LockOpenIcon, PlayIcon } from "@phosphor-icons/react";
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from "react";
import { memo } from "react";
import type { TLShapeId } from "tldraw";
import { CdnImage } from "@/components/common/cdn-image";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import type { LayerItem } from "./layer-item-utils";

export interface LayerRowProps {
  item: LayerItem;
  isActive: boolean;
  onSelect: (id: TLShapeId) => void;
  onToggleHidden: (id: TLShapeId) => void;
  onToggleLocked: (id: TLShapeId) => void;
  rowRef: (el: HTMLDivElement | null) => void;
}

// `content-visibility: auto` lets off-screen rows skip paint work without
// introducing virtualization. `contain-intrinsic-size` gives the browser a
// layout hint so scrollbar math stays stable while rows are skipped.
const ROW_STYLE = {
  contentVisibility: "auto",
  containIntrinsicSize: "48px auto",
} as const;

function LayerRowImpl({
  item,
  isActive,
  onSelect,
  onToggleHidden,
  onToggleLocked,
  rowRef,
}: LayerRowProps) {
  // Two distinct states: hover is a light dwell indicator, active is the
  // current canvas selection and gets heavier treatment — both a deeper bg
  // and a left-side accent bar rendered as a pseudo-element inside the row.
  const stateClass = isActive
    ? "bg-accent/65 before:absolute before:inset-y-1 before:left-0 before:w-0.5 before:rounded-r-full before:bg-foreground"
    : "hover:bg-accent/55";
  // Hidden shapes dim only the name; thumbnail + icons stay at full contrast
  // so users can still scan the list visually and tell which row is which.
  const nameToneClass = item.isHidden ? "text-muted-foreground" : "text-foreground";
  const nameWeightClass = isActive ? "font-medium" : "";

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(item.id);
    }
  };

  return (
    <div
      ref={rowRef}
      // The row needs nested <button>s for the eye/lock toggles. Nesting
      // real buttons is invalid HTML, so the row itself is a role=button div.
      // biome-ignore lint/a11y/useSemanticElements: see comment above
      role="button"
      tabIndex={0}
      onClick={() => onSelect(item.id)}
      onKeyDown={handleKeyDown}
      title={item.name}
      className={`group relative flex w-full cursor-default items-center gap-2 rounded-[8px] px-1.5 py-1 text-left transition-colors ${stateClass}`}
      style={ROW_STYLE}
    >
      <LayerThumbnail item={item} />
      <span
        className={`min-w-0 flex-1 truncate text-[13px] leading-[18px] ${nameToneClass} ${nameWeightClass}`}
      >
        {item.name}
      </span>
      <LayerActions
        id={item.id}
        isHidden={item.isHidden}
        isLocked={item.isLocked}
        onToggleHidden={onToggleHidden}
        onToggleLocked={onToggleLocked}
      />
    </div>
  );
}

interface LayerActionsProps {
  id: TLShapeId;
  isHidden: boolean;
  isLocked: boolean;
  onToggleHidden: (id: TLShapeId) => void;
  onToggleLocked: (id: TLShapeId) => void;
}

function LayerActions({
  id,
  isHidden,
  isLocked,
  onToggleHidden,
  onToggleLocked,
}: LayerActionsProps) {
  // Active state shows permanently; inactive state only appears on row hover.
  // `group-hover` is driven by the row wrapper's `group` class.
  const hiddenVisibility = isHidden ? "opacity-100" : "opacity-0 group-hover:opacity-100";
  const lockedVisibility = isLocked ? "opacity-100" : "opacity-0 group-hover:opacity-100";

  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <IconButton
        label={isHidden ? "Show" : "Hide"}
        visibility={hiddenVisibility}
        onClick={(event) => {
          event.stopPropagation();
          onToggleHidden(id);
        }}
      >
        {isHidden ? (
          <EyeSlashIcon className="h-3.5 w-3.5" weight="regular" />
        ) : (
          <EyeIcon className="h-3.5 w-3.5" weight="regular" />
        )}
      </IconButton>
      <IconButton
        label={isLocked ? "Unlock" : "Lock"}
        visibility={lockedVisibility}
        onClick={(event) => {
          event.stopPropagation();
          onToggleLocked(id);
        }}
      >
        {isLocked ? (
          <LockIcon className="h-3.5 w-3.5" weight="regular" />
        ) : (
          <LockOpenIcon className="h-3.5 w-3.5" weight="regular" />
        )}
      </IconButton>
    </div>
  );
}

interface IconButtonProps {
  label: string;
  visibility: string;
  onClick: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
}

function IconButton({ label, visibility, onClick, children }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={onClick}
      className={`flex h-6 w-6 items-center justify-center rounded-[6px] text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground focus-visible:opacity-100 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring ${visibility}`}
    >
      {children}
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
        item.type === "video" ? (
          <CdnImage
            src={item.thumbnailUrl ?? undefined}
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
          />
        ) : (
          <OptimizedCdnImage
            src={item.thumbnailUrl ?? undefined}
            preset="tiny"
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
            loading="lazy"
            decoding="async"
          />
        )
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
