import { TextTIcon } from "@phosphor-icons/react";
import { type ReactFlowState, useReactFlow, useStore } from "@xyflow/react";
import {
  createContext,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { shallow } from "zustand/shallow";
import { FloatingToolbarButton, floatingToolbarClass } from "@/components/canvas/floating-surface";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  type CanvasInsets,
  COMPOSER_WIDTH,
  type ComposerPlacement,
  insetArea,
  isInView,
  type LayoutRect,
  placeComposer,
  placeToolbar,
  viewportWithRoom,
} from "./selected-node-layout";
import { nodeFlowWheelGuard } from "./wheel-guard";

const BAR_INSET = 64;
const COMPACT_WIDTH = 760;
const PHONE_WIDTH = 640;
const CHROME = "[data-canvas-chrome], .react-flow__minimap, nav > .pointer-events-auto";
const FOCUSABLE = "[contenteditable='true'], textarea:not(:disabled)";

const SelectionFrameContext = createContext({
  compact: false,
  composerHidden: false,
  revealComposer: () => {},
});
export const useSelectionFrame = () => useContext(SelectionFrameContext);

function readInsets(pane: HTMLElement): CanvasInsets {
  const style = getComputedStyle(pane);
  const px = (name: string) => Number.parseFloat(style.getPropertyValue(name)) || 0;
  const bar = pane.ownerDocument.querySelector("[data-canvas-top-bar]")?.getBoundingClientRect();
  const barBottom = bar?.height ? bar.bottom - pane.getBoundingClientRect().top : 0;
  return {
    left: px("--agent-dock-inset") + px("--left-resource-inset"),
    right: px("--agent-right-dock-inset") + px("--right-drawer-inset"),
    top: Math.max(BAR_INSET, barBottom),
    bottom: BAR_INSET,
  };
}

function useCanvasInsets(pane: HTMLElement | null): CanvasInsets {
  const [insets, setInsets] = useState<CanvasInsets>({
    left: 0,
    right: 0,
    top: BAR_INSET,
    bottom: BAR_INSET,
  });
  useLayoutEffect(() => {
    if (!pane) return;
    const update = () => {
      const next = readInsets(pane);
      setInsets((previous) => (shallow(previous, next) ? previous : next));
    };
    update();
    const observer = new MutationObserver(update);
    for (let node = pane.parentElement; node && node !== document.body; node = node.parentElement)
      observer.observe(node, { attributes: true, attributeFilter: ["style", "class"] });
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [pane]);
  return insets;
}

function readChrome(pane: HTMLElement): LayoutRect[] {
  const root = pane.closest(".node-flow-canvas") ?? pane.parentElement ?? pane;
  const origin = pane.getBoundingClientRect();
  return [...root.querySelectorAll(CHROME)].flatMap((element) => {
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) return [];
    return [{ x: rect.x - origin.x, y: rect.y - origin.y, w: rect.width, h: rect.height }];
  });
}

const sameRects = (a: readonly LayoutRect[], b: readonly LayoutRect[]) =>
  a.length === b.length && a.every((rect, index) => shallow(rect, b[index]));

function useCanvasChrome(pane: HTMLElement | null, insets: CanvasInsets): LayoutRect[] {
  const [chrome, setChrome] = useState<LayoutRect[]>([]);
  useLayoutEffect(() => {
    void insets;
    if (!pane) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const next = readChrome(pane);
      setChrome((previous) => (sameRects(previous, next) ? previous : next));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    const observer = new MutationObserver(schedule);
    const root = pane.closest(".node-flow-canvas") ?? pane;
    observer.observe(root, { childList: true, subtree: true });
    root.addEventListener("transitionend", schedule);
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      root.removeEventListener("transitionend", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [pane, insets]);
  return chrome;
}

function useMeasured() {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const ref = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const measure = () => {
      const next = { w: element.offsetWidth, h: element.offsetHeight };
      setSize((previous) => (shallow(previous, next) ? previous : next));
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(element);
    const unguard = nodeFlowWheelGuard(element);
    return () => {
      observer?.disconnect();
      unguard?.();
    };
  }, []);
  return [size, ref] as const;
}

type NodeRect = LayoutRect & { dragging: boolean };

function selectionBounds(state: ReactFlowState, ids: readonly string[]): NodeRect | null {
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  let dragging = false;
  for (const id of ids) {
    const node = state.nodeLookup.get(id);
    if (!node) continue;
    const { x, y } = node.internals.positionAbsolute;
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + (node.measured.width ?? node.width ?? 0));
    bottom = Math.max(bottom, y + (node.measured.height ?? node.height ?? 0));
    dragging ||= node.dragging === true;
  }
  if (right < left) return null;
  return { x: left, y: top, w: right - left, h: bottom - top, dragging };
}

const keepArrowKeys = (event: KeyboardEvent) => {
  if (event.key.startsWith("Arrow")) event.stopPropagation();
};

export function SelectionFrame({
  nodeIds,
  label,
  toolbar,
  toolbarClassName,
  composer,
  composerTitle,
}: {
  nodeIds: readonly string[];
  label: string;
  toolbar?: ReactNode;
  toolbarClassName?: string;
  composer?: ReactNode;
  composerTitle?: string;
}) {
  const { t } = useTranslation("nodeFlow");
  const graph = useReactFlow();
  const pane = useStore((state) => state.domNode);
  const paneSize = useStore((state) => ({ w: state.width, h: state.height }), shallow);
  const [panX, panY, zoom] = useStore((state) => state.transform, shallow);
  const bounds = useStore((state) => selectionBounds(state, nodeIds), shallow);
  const insets = useCanvasInsets(pane);
  const chrome = useCanvasChrome(pane, insets);
  const phone = paneSize.w > 0 && paneSize.w < PHONE_WIDTH;
  const [sheetOpen, setSheetOpen] = useState(false);
  const hasComposer = Boolean(composer);
  const hadComposer = useRef(hasComposer);
  useEffect(() => {
    if (hasComposer && !hadComposer.current) setSheetOpen(true);
    hadComposer.current = hasComposer;
  }, [hasComposer]);
  const [toolbarSize, toolbarRef] = useMeasured();
  const [composerSize, measureComposer] = useMeasured();
  const composerElement = useRef<HTMLDivElement | null>(null);
  const composerRef = useCallback(
    (element: HTMLDivElement | null) => {
      composerElement.current = element;
      return measureComposer(element);
    },
    [measureComposer],
  );
  const key = nodeIds.join("|");
  const memory = useRef<{ key: string; placement: ComposerPlacement | null }>({
    key,
    placement: null,
  });
  const focusWhenVisible = useRef(false);

  const area = insetArea({ x: 0, y: 0, ...paneSize }, insets);
  const compact = area.w < COMPACT_WIDTH || zoom < 0.5;
  const toScreen = (rect: LayoutRect): LayoutRect => ({
    x: rect.x * zoom + panX,
    y: rect.y * zoom + panY,
    w: rect.w * zoom,
    h: rect.h * zoom,
  });
  const node = bounds && toScreen(bounds);
  const shown = node !== null && isInView(node, area) && !bounds?.dragging;
  const toolbarRect = node && toolbar && toolbarSize ? placeToolbar(node, toolbarSize, area) : null;

  let placement: ComposerPlacement | null = null;
  if (!phone && node && composer && composerSize && (!toolbar || toolbarSize)) {
    if (memory.current.key !== key) memory.current = { key, placement: null };
    const own = new Set(nodeIds);
    placement = placeComposer({
      node,
      toolbar: toolbarRect,
      area,
      composer: composerSize,
      chrome,
      current: memory.current.placement,
      neighbours: graph
        .getNodes()
        .filter((item) => !own.has(item.id) && !item.hidden)
        .map((item) =>
          toScreen({
            x: item.position.x,
            y: item.position.y,
            w: item.measured?.width ?? item.width ?? 0,
            h: item.measured?.height ?? item.height ?? 0,
          }),
        ),
    });
    memory.current.placement = placement ?? memory.current.placement;
  }
  const composerHidden = phone
    ? hasComposer && !sheetOpen
    : Boolean(composer && composerSize && !placement);

  const live = useRef({ bounds, area, composerSize, toolbarSize, zoom, phone });
  live.current = { bounds, area, composerSize, toolbarSize, zoom, phone };
  const revealComposer = useCallback(() => {
    const current = live.current;
    if (current.phone) {
      setSheetOpen(true);
      return;
    }
    if (!current.bounds) return;
    focusWhenVisible.current = true;
    void graph.setViewport(
      viewportWithRoom(
        {
          x: current.bounds.x,
          y: current.bounds.y,
          width: current.bounds.w,
          height: current.bounds.h,
        },
        current.area,
        current.composerSize ?? { w: COMPOSER_WIDTH, h: 200 },
        current.toolbarSize?.h ?? 42,
        current.zoom,
      ),
      {
        duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 200,
      },
    );
  }, [graph]);
  const visible = placement !== null && shown;
  useLayoutEffect(() => {
    if (!visible || !focusWhenVisible.current) return;
    focusWhenVisible.current = false;
    composerElement.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
  }, [visible]);

  const context = useMemo(
    () => ({ compact, composerHidden, revealComposer }),
    [compact, composerHidden, revealComposer],
  );
  const host = pane?.querySelector(".react-flow__renderer") ?? pane;
  if (!host || !bounds) return null;
  const width = placement?.width ?? Math.min(COMPOSER_WIDTH, Math.max(0, area.w - 16));
  return createPortal(
    <SelectionFrameContext value={context}>
      <TooltipProvider delayDuration={150}>
        {toolbar && (
          <div
            ref={toolbarRef}
            role="toolbar"
            aria-label={label}
            className={cn(
              floatingToolbarClass,
              "nodrag nopan nowheel absolute font-sans",
              toolbarClassName,
            )}
            style={{
              left: toolbarRect?.x ?? 0,
              top: toolbarRect?.y ?? 0,
              maxWidth: Math.max(0, area.w - 16),
              visibility: toolbarRect && shown ? "visible" : "hidden",
            }}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={keepArrowKeys}
          >
            {toolbar}
          </div>
        )}
        {composer && !phone && (
          // biome-ignore lint/a11y/noStaticElementInteractions: contains the composer's own controls.
          <div
            ref={composerRef}
            data-composer-side={placement?.side}
            className="nodrag nopan nowheel absolute z-50 font-sans"
            style={{
              left: placement?.x ?? 0,
              top: placement?.y ?? 0,
              width,
              visibility: visible ? "visible" : "hidden",
            }}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={keepArrowKeys}
          >
            {composer}
          </div>
        )}
        {composer && phone && (
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetContent
              side="bottom"
              aria-describedby={undefined}
              data-composer-sheet
              className="nodrag nopan nowheel flex max-h-[78dvh] flex-col gap-0 rounded-t-2xl p-0 font-sans [&_[data-node-composer]]:border-0 [&_[data-node-composer]]:bg-transparent [&_[data-node-composer]]:backdrop-blur-none [&_[data-composer-sheen]]:hidden [&_[data-composer-title]]:hidden"
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                (event.currentTarget as HTMLElement).focus({ preventScroll: true });
              }}
              onKeyDown={keepArrowKeys}
            >
              <SheetTitle className="shrink-0 px-3.5 pt-4 pb-2 text-sm font-semibold">
                {composerTitle ?? t("selected.prompt")}
              </SheetTitle>
              <div className="min-h-0 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
                {composer}
              </div>
            </SheetContent>
          </Sheet>
        )}
      </TooltipProvider>
    </SelectionFrameContext>,
    host,
  );
}

export function RevealComposerButton() {
  const { t } = useTranslation("nodeFlow");
  const { compact, composerHidden, revealComposer } = useSelectionFrame();
  if (!composerHidden) return null;
  return (
    <FloatingToolbarButton
      label={t("selected.prompt")}
      icon={<TextTIcon className="h-4 w-4" />}
      compact={compact}
      onClick={revealComposer}
    />
  );
}
