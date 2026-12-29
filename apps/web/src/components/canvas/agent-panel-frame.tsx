import {
  ArrowsInSimpleIcon,
  ArrowsLeftRightIcon,
  ArrowsOutSimpleIcon,
  SidebarSimpleIcon,
} from "@phosphor-icons/react";
import {
  type ComponentPropsWithoutRef,
  forwardRef,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { BetaBadge } from "@/components/common/beta-badge";
import { OverlayLayer } from "@/components/ui/overlay-layer";
import { cn } from "@/lib/utils";
import {
  AGENT_PANEL_MAX_WIDTH,
  AGENT_PANEL_MAXIMIZED_MAX_WIDTH,
  AGENT_PANEL_MIN_WIDTH,
  type AgentPanelSide,
  getEffectiveAgentPanelWidth,
} from "@/stores/agent-panel-layout";
import { useAgentStore } from "@/stores/use-agent-store";

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const TOGGLE_PANEL_SHORTCUT = IS_MAC ? "⌘/" : "Ctrl+/";

function preventHorizontalSwipe(event: React.WheelEvent) {
  if (event.deltaX > 0) {
    event.preventDefault();
  }
}

function stopPanelEventPropagation(event: React.SyntheticEvent) {
  event.stopPropagation();
}

export function useAgentPanelWidth() {
  const agentPanelWidth = useAgentStore((state) => state.agentPanelWidth);
  const isMaximized = useAgentStore((state) => state.isMaximized);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : AGENT_PANEL_MAXIMIZED_MAX_WIDTH + 24,
  );
  useEffect(() => {
    const handleResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);
  return getEffectiveAgentPanelWidth(agentPanelWidth, isMaximized, viewportWidth);
}

interface AgentPanelFrameProps extends ComponentPropsWithoutRef<"aside"> {
  header?: ReactNode;
  footer: ReactNode;
  side: AgentPanelSide;
  onToggleSide: () => void;
  onClose: () => void;
}

export const AgentPanelFrame = forwardRef<HTMLElement, AgentPanelFrameProps>(
  function AgentPanelFrame(
    { header, footer, side, onToggleSide, onClose, className, children, ...props },
    ref,
  ) {
    const { t } = useTranslation("canvas");
    const agentPanelWidth = useAgentStore((state) => state.agentPanelWidth);
    const setAgentPanelWidth = useAgentStore((state) => state.setAgentPanelWidth);
    const isMaximized = useAgentStore((state) => state.isMaximized);
    const toggleMaximized = useAgentStore((state) => state.toggleMaximized);
    const setMaximized = useAgentStore((state) => state.setMaximized);
    const resizeDragRef = useRef<{ startX: number; startWidth: number } | null>(null);
    const [isResizing, setIsResizing] = useState(false);
    const effectiveWidth = useAgentPanelWidth();

    const handleResizePointerDown = useCallback(
      (event: React.PointerEvent<HTMLHRElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        if (isMaximized) setMaximized(false);
        resizeDragRef.current = { startX: event.clientX, startWidth: agentPanelWidth };
        setIsResizing(true);
      },
      [agentPanelWidth, isMaximized, setMaximized],
    );

    const handleResizeKeyDown = useCallback(
      (event: React.KeyboardEvent<HTMLHRElement>) => {
        const direction = side === "right" ? -1 : 1;
        if (event.key === "ArrowRight") {
          event.preventDefault();
          if (isMaximized) setMaximized(false);
          setAgentPanelWidth(agentPanelWidth + 24 * direction);
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          if (isMaximized) setMaximized(false);
          setAgentPanelWidth(agentPanelWidth - 24 * direction);
        } else if (event.key === "Home") {
          event.preventDefault();
          if (isMaximized) setMaximized(false);
          setAgentPanelWidth(AGENT_PANEL_MIN_WIDTH);
        } else if (event.key === "End") {
          event.preventDefault();
          if (isMaximized) setMaximized(false);
          setAgentPanelWidth(AGENT_PANEL_MAX_WIDTH);
        }
      },
      [side, agentPanelWidth, isMaximized, setAgentPanelWidth, setMaximized],
    );

    useEffect(() => {
      if (!isResizing) return;

      const previousCursor = document.body.style.cursor;
      const previousUserSelect = document.body.style.userSelect;
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      let resizeRafId: number | null = null;
      let pendingWidth: number | null = null;

      const flushWidth = () => {
        resizeRafId = null;
        if (pendingWidth !== null) {
          setAgentPanelWidth(pendingWidth);
          pendingWidth = null;
        }
      };

      const handlePointerMove = (event: PointerEvent) => {
        const drag = resizeDragRef.current;
        if (!drag) return;
        const deltaX = event.clientX - drag.startX;
        pendingWidth = drag.startWidth + (side === "right" ? -deltaX : deltaX);
        if (resizeRafId === null) {
          resizeRafId = requestAnimationFrame(flushWidth);
        }
      };

      const stopResize = () => {
        if (resizeRafId !== null) {
          cancelAnimationFrame(resizeRafId);
          resizeRafId = null;
        }
        if (pendingWidth !== null) {
          setAgentPanelWidth(pendingWidth);
          pendingWidth = null;
        }
        resizeDragRef.current = null;
        setIsResizing(false);
      };

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", stopResize);
      window.addEventListener("pointercancel", stopResize);

      return () => {
        if (resizeRafId !== null) {
          cancelAnimationFrame(resizeRafId);
        }
        document.body.style.cursor = previousCursor;
        document.body.style.userSelect = previousUserSelect;
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", stopResize);
        window.removeEventListener("pointercancel", stopResize);
      };
    }, [side, isResizing, setAgentPanelWidth]);

    const isRightSide = side === "right";
    const dockTitle = t(isRightSide ? "shortcutsMenus.dockLeft" : "shortcutsMenus.dockRight");
    const maximizeTitle = t(
      isMaximized ? "shortcutsMenus.restoreChat" : "shortcutsMenus.maximizeChat",
    );
    const collapseTitle = `${t("chat.closePanel")} (${TOGGLE_PANEL_SHORTCUT})`;

    return (
      <OverlayLayer.Provider value={200}>
        <aside
          {...props}
          ref={ref}
          data-agent-panel={side}
          onWheelCapture={preventHorizontalSwipe}
          onCopy={stopPanelEventPropagation}
          onCut={stopPanelEventPropagation}
          onPaste={stopPanelEventPropagation}
          onDragStart={stopPanelEventPropagation}
          className={cn(
            "pointer-events-auto fixed inset-y-0 z-200 flex w-full max-w-full select-text flex-col border-border/80 bg-popover/82 backdrop-blur-md overscroll-contain md:min-w-[320px]",
            isRightSide
              ? "right-0 border-l shadow-[-18px_0_48px_hsl(var(--background)/0.28)]"
              : "left-0 border-r shadow-[18px_0_48px_hsl(var(--background)/0.28)]",
            className,
          )}
          style={{ width: effectiveWidth }}
        >
          <hr
            aria-label={t("chat.resizePanel")}
            aria-orientation="vertical"
            aria-valuemin={AGENT_PANEL_MIN_WIDTH}
            aria-valuemax={AGENT_PANEL_MAX_WIDTH}
            aria-valuenow={effectiveWidth}
            tabIndex={0}
            onPointerDown={handleResizePointerDown}
            onKeyDown={handleResizeKeyDown}
            className={cn(
              "absolute inset-y-0 z-20 m-0 flex h-auto w-3 border-0 cursor-col-resize justify-center outline-hidden transition-colors before:my-3 before:w-px before:rounded-full before:bg-transparent before:transition-colors hover:bg-foreground/2 hover:before:bg-border focus-visible:before:bg-ring",
              isRightSide ? "-left-1.5" : "-right-1.5",
              isResizing && "bg-foreground/3 before:bg-ring",
            )}
          />
          <div className="flex items-center gap-1 border-border/60 border-b py-1.5 pr-2 pl-1.5">
            <div className="flex min-w-0 flex-1 items-center">{isRightSide ? null : header}</div>
            <BetaBadge label={t("chat.betaLabel")} className="shrink-0" />
            <button
              type="button"
              onClick={onToggleSide}
              className="shrink-0 rounded-[10px] p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label={dockTitle}
              title={dockTitle}
            >
              <ArrowsLeftRightIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleMaximized}
              className="shrink-0 rounded-[10px] p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label={maximizeTitle}
              title={maximizeTitle}
            >
              {isMaximized ? (
                <ArrowsInSimpleIcon className="h-4 w-4" />
              ) : (
                <ArrowsOutSimpleIcon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex shrink-0 items-center gap-1 rounded-[10px] p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label={collapseTitle}
              title={collapseTitle}
            >
              <SidebarSimpleIcon className="h-4 w-4" />
              <kbd className="hidden rounded border border-border/70 bg-muted/60 px-1 py-0.5 font-sans text-[10px] leading-none text-muted-foreground sm:inline-block">
                {TOGGLE_PANEL_SHORTCUT}
              </kbd>
            </button>
          </div>

          {children}

          <div className="relative border-t border-border/80 bg-[linear-gradient(180deg,hsl(var(--popover)/0.96),hsl(var(--popover)/0.9))]">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-[linear-gradient(180deg,hsl(var(--background)/0.12),transparent)]" />
            <div className="relative">{footer}</div>
          </div>
        </aside>
      </OverlayLayer.Provider>
    );
  },
);
