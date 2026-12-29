import { LockSimpleIcon, PlusIcon, XIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface RefImage {
  id: string;
  src: string;
  locked: boolean;
  name?: string;
  mediaType?: "image" | "video" | "audio";
  file?: File;
  uploadedSrc?: string;
  status?: "local" | "uploading" | "ready" | "failed";
}

export interface ReferenceStackTransform {
  x: number;
  y: number;
  rotate: number;
  zIndex: number;
}

export const MAX_VISIBLE_REFERENCE_STACK_ITEMS = 5;

const STACK_LAYOUTS: Array<{
  collapsed: ReferenceStackTransform;
  expanded: ReferenceStackTransform;
}> = [
  {
    collapsed: { x: 0, y: 0, rotate: -8, zIndex: 30 },
    expanded: { x: 0, y: 0, rotate: -4, zIndex: 30 },
  },
  {
    collapsed: { x: 7, y: 2, rotate: 5, zIndex: 29 },
    expanded: { x: 42, y: -2, rotate: 3, zIndex: 29 },
  },
  {
    collapsed: { x: 14, y: -1, rotate: -2, zIndex: 28 },
    expanded: { x: 84, y: 1, rotate: -2, zIndex: 28 },
  },
  {
    collapsed: { x: 20, y: 3, rotate: 8, zIndex: 27 },
    expanded: { x: 126, y: -1, rotate: 4, zIndex: 27 },
  },
  {
    collapsed: { x: 26, y: 0, rotate: -5, zIndex: 26 },
    expanded: { x: 168, y: 2, rotate: -3, zIndex: 26 },
  },
];

const PORTRAIT_STACK_LAYOUTS: Array<{
  collapsed: ReferenceStackTransform;
  expanded: ReferenceStackTransform;
}> = [
  {
    collapsed: { x: 14, y: 4, rotate: -5, zIndex: 30 },
    expanded: { x: 0, y: 4, rotate: -8, zIndex: 30 },
  },
  {
    collapsed: { x: 2, y: 7, rotate: 7, zIndex: 29 },
    expanded: { x: 60, y: 2, rotate: 5, zIndex: 29 },
  },
  {
    collapsed: { x: 24, y: 3, rotate: -2, zIndex: 28 },
    expanded: { x: 120, y: 5, rotate: -3, zIndex: 28 },
  },
  {
    collapsed: { x: 10, y: 1, rotate: 4, zIndex: 27 },
    expanded: { x: 180, y: 2, rotate: 7, zIndex: 27 },
  },
  {
    collapsed: { x: 30, y: 8, rotate: -7, zIndex: 26 },
    expanded: { x: 240, y: 4, rotate: -5, zIndex: 26 },
  },
];

export function getReferenceStackLayout(index: number, variant: "square" | "portrait" = "square") {
  const layouts = variant === "portrait" ? PORTRAIT_STACK_LAYOUTS : STACK_LAYOUTS;
  return layouts[index % layouts.length];
}

export function getVisibleReferenceStackItems<T>(
  items: readonly T[],
  maxVisible = MAX_VISIBLE_REFERENCE_STACK_ITEMS,
) {
  const visibleCount = Math.max(0, maxVisible);
  const visibleItems = items.slice(0, visibleCount);
  return {
    items: visibleItems,
    overflowCount: Math.max(0, items.length - visibleItems.length),
  };
}

interface ReferenceImageStackProps {
  refs: RefImage[];
  onRemove: (id: string) => void;
  addMenuItems?: Array<{
    id: string;
    label: string;
    icon: ReactNode;
    onSelect: () => void;
  }>;
  addLabel: string;
  removeLabel: string;
  lockedLabel: string;
  uploadingLabel?: string;
  limitLabel?: string;
  maxRefs?: number;
  hideAddWhenFull?: boolean;
  empty?: boolean;
  variant?: "square" | "portrait";
  className?: string;
}

export function ReferenceImageStack({
  refs,
  onRemove,
  addMenuItems = [],
  addLabel,
  removeLabel,
  lockedLabel,
  uploadingLabel,
  limitLabel,
  maxRefs,
  hideAddWhenFull = false,
  empty = false,
  variant = "square",
  className = "",
}: ReferenceImageStackProps) {
  const [expanded, setExpanded] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const canAdd = maxRefs === undefined || refs.length < maxRefs;
  const visible = getVisibleReferenceStackItems(refs);
  const shouldRender = refs.length > 0 || empty || canAdd;

  useEffect(() => {
    if (!canAdd || addMenuItems.length <= 1) setShowMenu(false);
  }, [canAdd, addMenuItems.length]);

  if (!shouldRender) return null;

  const menuOpen = showMenu && canAdd && addMenuItems.length > 1;
  const isExpanded = expanded || menuOpen;
  const hasItems = visible.items.length > 0;
  const isPortrait = variant === "portrait";
  const itemWidth = isPortrait ? 56 : 44;
  const itemHeight = isPortrait ? 76 : 44;
  const itemTop = isPortrait ? 0 : 4;
  const stackHeight = isPortrait ? 84 : 56;
  let addWidth = 40;
  let addHeight = 40;
  let addRadiusClass = "rounded-[7px]";
  let addY = 4;
  let addRotation = 0;
  let stackWidth = isPortrait ? 68 : 44;
  let addX = isPortrait ? 5 : 0;

  if (isPortrait) {
    addWidth = 56;
    addHeight = 76;
    addY = hasItems && !isExpanded ? 4 : 0;
    addRotation = hasItems ? 7 : -8;
    if (hasItems && !isExpanded) {
      addWidth = 44;
      addHeight = 44;
      addRadiusClass = "rounded-full";
      addY = 38;
      addRotation = 0;
    }
  } else if (hasItems && !isExpanded) {
    addWidth = 32;
    addHeight = 32;
    addRadiusClass = "rounded-full";
    addY = 24;
  }

  if (hasItems && isPortrait) {
    stackWidth = isExpanded ? 60 * visible.items.length + 64 : 112;
    addX = isExpanded ? 60 * visible.items.length : 60;
  } else if (hasItems) {
    stackWidth = isExpanded ? 42 * visible.items.length + 42 : 76;
    addX = isExpanded ? 42 * visible.items.length : 34;
  }

  const addButtonTransform = `translate(${addX}px, ${addY}px) rotate(${addRotation}deg)`;
  const addButtonTitle = canAdd ? addLabel : (limitLabel ?? addLabel);

  return (
    <fieldset
      className={`relative flex min-w-0 items-center ${className}`}
      style={{ width: stackWidth, height: stackHeight }}
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onFocusCapture={() => setExpanded(true)}
      onBlurCapture={(event) => {
        if (!menuOpen && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setExpanded(false);
        }
      }}
    >
      {visible.items.map((ref, index) => {
        const layout = getReferenceStackLayout(index, variant);
        const transform = isExpanded ? layout.expanded : layout.collapsed;
        const isUploading = ref.status === "uploading";
        return (
          <div
            key={ref.id}
            className="group absolute left-0 transition-transform duration-200 ease-out motion-reduce:transition-none"
            style={{
              top: itemTop,
              width: itemWidth,
              height: itemHeight,
              transform: `translate(${transform.x}px, ${transform.y}px) rotate(${transform.rotate}deg)`,
              zIndex: transform.zIndex,
            }}
          >
            <div className="h-full w-full overflow-hidden rounded-[7px] border border-border/80 bg-accent shadow-[0_8px_18px_rgba(0,0,0,0.22)]">
              <OptimizedCdnImage
                src={ref.src}
                preset="thumb"
                alt=""
                draggable={false}
                className="h-full w-full object-cover"
                loading="lazy"
                decoding="async"
              />
            </div>
            {isUploading ? (
              <output
                aria-live="polite"
                className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-muted text-muted-foreground"
                title={uploadingLabel}
              >
                <BerryOrbit className="size-2.5" />
                <span className="sr-only">{uploadingLabel}</span>
              </output>
            ) : ref.locked ? (
              <span
                className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-muted text-muted-foreground"
                title={lockedLabel}
              >
                <LockSimpleIcon className="h-2.5 w-2.5" weight="fill" />
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onRemove(ref.id)}
                className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-destructive-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                title={removeLabel}
              >
                <XIcon className="h-2.5 w-2.5" />
              </button>
            )}
          </div>
        );
      })}

      {visible.overflowCount > 0 && (
        <span className="absolute bottom-0 left-8 z-40 rounded-full border border-border/80 bg-background/95 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
          +{visible.overflowCount}
        </span>
      )}

      {canAdd || !hideAddWhenFull ? (
        <div className="absolute left-0 top-1 z-50">
          {canAdd && addMenuItems.length > 1 ? (
            <DropdownMenu modal={false} open={menuOpen} onOpenChange={setShowMenu}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={`flex ${addRadiusClass} items-center justify-center border border-dashed border-border/80 bg-muted/85 text-muted-foreground shadow-[0_8px_18px_rgba(0,0,0,0.2)] transition-[transform,background-color,border-color,color] duration-200 hover:border-border hover:bg-accent/85 hover:text-foreground motion-reduce:transition-none`}
                  style={{
                    width: addWidth,
                    height: addHeight,
                    transform: addButtonTransform,
                  }}
                  title={addButtonTitle}
                  aria-label={addButtonTitle}
                >
                  <PlusIcon className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                side="bottom"
                sideOffset={8}
                className="z-260 w-44 rounded-[10px] border-border/80 bg-popover/90 p-1 backdrop-blur-md"
              >
                {addMenuItems.map((item) => (
                  <DropdownMenuItem
                    key={item.id}
                    onSelect={() => item.onSelect()}
                    className="gap-2.5 rounded-[7px] px-3 py-2 text-xs text-muted-foreground focus:bg-accent/85 focus:text-foreground"
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <button
              type="button"
              disabled={!canAdd}
              onClick={() => {
                if (!canAdd) return;
                addMenuItems[0]?.onSelect();
              }}
              className={`flex ${addRadiusClass} items-center justify-center border border-dashed border-border/80 bg-muted/85 text-muted-foreground shadow-[0_8px_18px_rgba(0,0,0,0.2)] transition-[transform,background-color,border-color,color] duration-200 hover:border-border hover:bg-accent/85 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none`}
              style={{
                width: addWidth,
                height: addHeight,
                transform: addButtonTransform,
              }}
              title={addButtonTitle}
              aria-label={addButtonTitle}
            >
              <PlusIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      ) : null}
    </fieldset>
  );
}
