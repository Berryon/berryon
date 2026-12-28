import { CheckIcon, MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { type ReactNode, type RefObject, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { isComposingKey } from "@/lib/ime-keyboard";
import { hasOpenRadixOverlay } from "@/lib/overlay-keyboard";
import { cn } from "@/lib/utils";

const MINIMAP_STORAGE_KEY = "berryon:minimap-open";

function readMinimapOpen() {
  try {
    return localStorage.getItem(MINIMAP_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function persistMinimapOpen(isOpen: boolean) {
  try {
    localStorage.setItem(MINIMAP_STORAGE_KEY, isOpen ? "true" : "false");
  } catch {}
}

export function useMinimapOpen() {
  const [isOpen, setIsOpen] = useState(readMinimapOpen);
  const toggle = () => {
    setIsOpen((value) => {
      persistMinimapOpen(!value);
      return !value;
    });
  };
  return [isOpen, toggle] as const;
}

export function useDismissNavPanel(
  rootRef: RefObject<HTMLElement | null>,
  isOpen: boolean,
  close: () => void,
) {
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        isComposingKey(event) ||
        event.key !== "Escape" ||
        hasOpenRadixOverlay()
      ) {
        return;
      }
      event.preventDefault();
      close();
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
    };
  }, [close, isOpen, rootRef]);
}

export function NavButton({
  title,
  active,
  disabled,
  onClick,
  children,
}: {
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={title}
      title={title}
      aria-pressed={active}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "relative flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-35",
        active ? "bg-background/95 text-foreground" : "hover:bg-accent/85 hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

export function CanvasNavigationRegion({
  ref,
  label,
  hiddenOnPhone,
  ownsShortcuts,
  children,
}: {
  ref: RefObject<HTMLDivElement | null>;
  label: string;
  hiddenOnPhone: boolean;
  ownsShortcuts: boolean;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: persistent canvas chrome is a labelled region, never a toolbar
    <div
      ref={ref}
      role="region"
      aria-label={label}
      data-canvas-shortcuts={ownsShortcuts ? "off" : undefined}
      className={cn(
        "pointer-events-auto absolute bottom-3 z-260 flex items-center gap-1.5 transition-[right] duration-200 ease-out",
        hiddenOnPhone && "max-md:hidden",
      )}
      style={{
        right: "calc(var(--right-drawer-inset, 0px) + var(--agent-right-dock-inset, 0px) + 12px)",
      }}
    >
      {children}
    </div>
  );
}

export function CanvasNavigationPill({ children }: { children: ReactNode }) {
  return (
    <div
      data-canvas-chrome
      className="flex h-9 items-center gap-0.5 rounded-full border border-border/80 bg-popover/75 px-1.5 backdrop-blur-md"
    >
      {children}
    </div>
  );
}

export function CanvasMinimapFrame({ children }: { children: ReactNode }) {
  return (
    <div
      data-canvas-chrome
      className="absolute right-0 bottom-[calc(100%+8px)] overflow-hidden rounded-[12px] border border-border/80 bg-popover/75 p-1 shadow-[0_12px_32px_rgba(0,0,0,0.24)] backdrop-blur-md"
    >
      {children}
    </div>
  );
}

export function ZoomMenu({ children }: { children: ReactNode }) {
  return (
    <div
      role="menu"
      className="absolute right-0 bottom-[calc(100%+8px)] min-w-[116px] rounded-[12px] border border-border/80 bg-popover/75 p-1 backdrop-blur-md"
    >
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

export function ZoomMenuDivider() {
  return <div className="my-1 h-px bg-border/80" />;
}

export function ZoomMenuItem({
  onClick,
  checked,
  children,
}: {
  onClick: () => void;
  checked?: boolean;
  children: ReactNode;
}) {
  const toggle = checked === undefined ? {} : { role: "menuitemcheckbox", "aria-checked": checked };
  return (
    <button
      type="button"
      {...toggle}
      onClick={onClick}
      className="flex h-7 w-full items-center gap-3 whitespace-nowrap rounded-[7px] px-2 text-left text-[12px] text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
    >
      {children}
      {checked ? <CheckIcon size={14} className="ml-auto text-foreground" aria-hidden /> : null}
    </button>
  );
}

export function ZoomStepper({
  percent,
  menuOpen,
  onToggleMenu,
  onStep,
}: {
  percent: string;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onStep: (direction: "in" | "out") => void;
}) {
  const { t } = useTranslation("canvas");
  return (
    <>
      <NavButton title={t("nav.zoomOut")} onClick={() => onStep("out")}>
        <MinusIcon size={18} weight="regular" />
      </NavButton>
      <button
        type="button"
        title={t("nav.zoomOptions")}
        aria-expanded={menuOpen}
        onClick={onToggleMenu}
        className={cn(
          "flex h-7 min-w-[42px] items-center justify-center rounded-full px-2 text-[12px] font-medium tabular-nums transition-colors",
          menuOpen ? "bg-background/95 text-foreground" : "text-foreground/90 hover:bg-accent/85",
        )}
      >
        {percent}
      </button>
      <NavButton title={t("nav.zoomIn")} onClick={() => onStep("in")}>
        <PlusIcon size={18} weight="regular" />
      </NavButton>
    </>
  );
}
