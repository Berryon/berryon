import { useDraggable, useDroppable } from "@dnd-kit/core";
import {
  CaretDownIcon,
  CaretRightIcon,
  EyeIcon,
  EyeSlashIcon,
  LockIcon,
  LockOpenIcon,
  StackIcon,
} from "@phosphor-icons/react";
import type { MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import type { LayerItem } from "./layer-item-utils";

export function LayerRow({
  item,
  active,
  collapsed,
  onSelect,
  onToggle,
  onHidden,
  onLock,
  onRename,
  drop,
}: {
  item: LayerItem;
  active: boolean;
  collapsed: boolean;
  drop?: "above" | "inside" | "below";
  onSelect: (event: MouseEvent | React.KeyboardEvent) => void;
  onToggle: () => void;
  onHidden: () => void;
  onLock: () => void;
  onRename: (name: string) => void;
}) {
  const { t } = useTranslation("canvas");
  const hidden = item.isHidden || item.ancestorHidden;
  const locked = item.isLocked || item.ancestorLocked;
  const drag = useDraggable({ id: item.id, disabled: locked });
  const target = useDroppable({ id: item.id });
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: keyboard actions use capture to precede tldraw's native listener
    <div
      role="treeitem"
      aria-selected={active}
      aria-level={item.depth + 1}
      aria-expanded={item.type === "group" ? !collapsed : undefined}
      tabIndex={0}
      data-layer-id={item.id}
      ref={(node) => {
        drag.setNodeRef(node);
        target.setNodeRef(node);
      }}
      onPointerDown={(event) => {
        if ((event.target as Element).closest("button, input")) return;
        event.stopPropagation();
        drag.listeners?.onPointerDown?.(event);
      }}
      onClick={onSelect}
      // Capture before tldraw's native container listener can nudge the artwork.
      onKeyDownCapture={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "F2") {
          e.preventDefault();
          e.stopPropagation();
          const name = window.prompt(t("layers.rename"), item.name);
          if (name !== null) onRename(name);
        }
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          onSelect(e);
        }
        if ((e.key === "ArrowLeft" && !collapsed) || (e.key === "ArrowRight" && collapsed)) {
          e.preventDefault();
          e.stopPropagation();
          onToggle();
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          e.stopPropagation();
          const rows = Array.from(
            e.currentTarget.parentElement!.querySelectorAll<HTMLElement>('[role="treeitem"]'),
          );
          rows[rows.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
        }
      }}
      className={`group/layer relative flex min-h-9 min-w-0 items-center gap-1 rounded-[6px] border-y pr-1 text-xs outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring ${active || drop === "inside" ? "bg-accent ring-1 ring-inset ring-border" : "hover:bg-accent/50"} ${drop === "above" ? "border-t-foreground" : "border-t-transparent"} ${drop === "below" ? "border-b-foreground" : "border-b-transparent"}`}
      // ponytail: indentation caps at six levels to retain controls on narrow panels; aria-level and the breadcrumb retain full depth.
      style={{ paddingLeft: 4 + Math.min(item.depth, 6) * 12 }}
    >
      <button
        type="button"
        className="flex h-7 w-4 shrink-0 items-center justify-center text-muted-foreground"
        aria-label={t(collapsed ? "layers.expand" : "layers.collapse")}
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        disabled={item.type !== "group"}
      >
        {item.type === "group" && (collapsed ? <CaretRightIcon /> : <CaretDownIcon />)}
      </button>
      {item.thumbnailUrl ? (
        <OptimizedCdnImage
          src={item.thumbnailUrl}
          preset="tiny"
          alt=""
          draggable={false}
          className="h-6 w-6 shrink-0 rounded object-cover"
        />
      ) : (
        <span className="flex h-6 w-6 shrink-0 items-center justify-center text-muted-foreground">
          {item.type === "group" ? (
            <StackIcon />
          ) : (
            { text: "T", image: "◇", video: "◇", shape: "◇" }[item.type]
          )}
        </span>
      )}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: F2 on the tree row provides keyboard renaming */}
      <span
        className={`min-w-0 flex-1 truncate ${hidden ? "text-muted-foreground" : "text-foreground"} ${item.type === "group" || active ? "font-medium" : ""}`}
        title={item.name}
        onDoubleClick={(e) => {
          e.stopPropagation();
          const name = window.prompt(t("layers.rename"), item.name);
          if (name !== null) onRename(name);
        }}
      >
        {item.name}
      </span>
      <button
        type="button"
        className="flex h-7 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-background/60 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-35"
        disabled={item.ancestorLocked || item.ancestorHidden}
        title={t(item.ancestorHidden ? "layers.hiddenByGroup" : "layers.visibility")}
        aria-label={t(hidden ? "layers.show" : "layers.hide")}
        onClick={(e) => {
          e.stopPropagation();
          onHidden();
        }}
      >
        {hidden ? <EyeSlashIcon /> : <EyeIcon />}
      </button>
      <button
        type="button"
        className="flex h-7 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-background/60 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-35"
        disabled={item.ancestorLocked}
        title={t(item.ancestorLocked ? "layers.lockedByGroup" : "layers.lock")}
        aria-label={t(locked ? "layers.unlock" : "layers.lock")}
        onClick={(e) => {
          e.stopPropagation();
          onLock();
        }}
      >
        {locked ? <LockIcon /> : <LockOpenIcon />}
      </button>
    </div>
  );
}
