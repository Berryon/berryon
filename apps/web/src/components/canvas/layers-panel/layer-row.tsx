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
import { type MouseEvent, useEffect, useRef, useState } from "react";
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
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(item.name);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const drag = useDraggable({ id: item.id, disabled: locked || renaming });
  useEffect(() => {
    if (!renaming) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [renaming]);
  const startRename = () => {
    if (locked) return;
    setDraft(item.name);
    setRenaming(true);
  };
  const finishRename = (commit: boolean) => {
    if (!renaming) return;
    setRenaming(false);
    const next = draft.trim();
    if (commit && next && next !== item.name) onRename(next);
    rowRef.current?.focus();
  };
  // Controls stay visible while they carry state (hidden/locked) so the row reads at a glance.
  const controlVisibility = (pinned: boolean) =>
    pinned
      ? "opacity-100"
      : "opacity-0 group-hover/layer:opacity-100 group-focus-within/layer:opacity-100 focus-visible:opacity-100";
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
        rowRef.current = node;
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
          startRename();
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
        aria-label={
          item.type === "group" ? t(collapsed ? "layers.expand" : "layers.collapse") : undefined
        }
        aria-hidden={item.type === "group" ? undefined : true}
        tabIndex={item.type === "group" ? undefined : -1}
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
      {renaming ? (
        <input
          ref={inputRef}
          value={draft}
          aria-label={t("workspaceDrawers.layers.rename")}
          maxLength={120}
          onChange={(e) => setDraft(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          onBlur={() => finishRename(true)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              finishRename(true);
            }
            if (e.key === "Escape") {
              e.preventDefault();
              finishRename(false);
            }
          }}
          className="h-6 min-w-0 flex-1 rounded-[4px] border border-ring/60 bg-background/70 px-1.5 text-xs text-foreground outline-hidden"
        />
      ) : (
        // biome-ignore lint/a11y/noStaticElementInteractions: F2 on the tree row provides keyboard renaming
        <span
          className={`min-w-0 flex-1 truncate ${hidden ? "text-muted-foreground" : "text-foreground"} ${item.type === "group" || active ? "font-medium" : ""}`}
          title={item.name}
          onDoubleClick={(e) => {
            e.stopPropagation();
            startRename();
          }}
        >
          {item.name}
        </span>
      )}
      <button
        type="button"
        className={`flex h-7 w-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-opacity hover:bg-background/60 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-35 ${controlVisibility(hidden)}`}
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
        className={`flex h-7 w-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-opacity hover:bg-background/60 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-35 ${controlVisibility(locked)}`}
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
