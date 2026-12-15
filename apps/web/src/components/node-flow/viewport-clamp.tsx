import { useStore } from "@xyflow/react";
import { type ReactNode, useLayoutEffect, useRef } from "react";

const VIEWPORT_MARGIN = 12;
/** Bottom clearance for the canvas's fixed bottom bar (zoom controls, storyboard, batch). */
const BOTTOM_MARGIN = 64;

/**
 * Shift along one axis that keeps a panel of `[left, right]` inside `[bounds.left + margin,
 * bounds.right - endMargin]`. A panel larger than the bounds is pinned to the start edge so its
 * start stays readable; callers keep panels smaller than the viewport (`max-width`).
 */
export function getNodeFlowViewportShift(
  panel: { left: number; right: number },
  bounds: { left: number; right: number },
  margin = VIEWPORT_MARGIN,
  endMargin = margin,
): number {
  const min = bounds.left + margin;
  const max = bounds.right - endMargin;
  let shift = 0;
  if (panel.right > max) shift = max - panel.right;
  if (panel.left + shift < min) shift = min - panel.left;
  return shift;
}

/**
 * Keeps a node toolbar panel (the composer) inside the canvas viewport. React Flow centers the
 * toolbar under its node, so a node near the right or bottom edge pushed the composer, and its
 * run button, off-screen. The shift is re-measured on pan, zoom and resize and applied with the
 * CSS `translate` property, which composes with React Flow's own `transform`. Near the bottom the
 * panel may overlap its own node; the controls staying reachable matters more.
 */
export function NodeFlowViewportClamp({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // Subscribing here (not in the composer) re-renders only this wrapper while panning.
  const transform = useStore((state) => state.transform);
  const paneWidth = useStore((state) => state.width);
  const paneHeight = useStore((state) => state.height);

  // biome-ignore lint/correctness/useExhaustiveDependencies: pan/zoom/resize must re-measure.
  useLayoutEffect(() => {
    const element = ref.current;
    const pane = element?.closest(".react-flow");
    if (!element || !pane) return;
    const apply = () => {
      const appliedX = Number(element.dataset.viewportShiftX ?? 0);
      const appliedY = Number(element.dataset.viewportShiftY ?? 0);
      const rect = element.getBoundingClientRect();
      const bounds = pane.getBoundingClientRect();
      const shiftX = getNodeFlowViewportShift(
        { left: rect.left - appliedX, right: rect.right - appliedX },
        bounds,
      );
      const shiftY = getNodeFlowViewportShift(
        { left: rect.top - appliedY, right: rect.bottom - appliedY },
        { left: bounds.top, right: bounds.bottom },
        VIEWPORT_MARGIN,
        BOTTOM_MARGIN,
      );
      if (shiftX === appliedX && shiftY === appliedY) return;
      element.dataset.viewportShiftX = String(shiftX);
      element.dataset.viewportShiftY = String(shiftY);
      element.style.translate = shiftX || shiftY ? `${shiftX}px ${shiftY}px` : "";
    };
    apply();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(apply);
    observer.observe(element);
    observer.observe(pane);
    // React Flow moves the toolbar with a transform when a node is dragged.
    // Neither the pane size nor the viewport changes during that movement.
    const toolbar = element.closest(".react-flow__node-toolbar");
    const movement =
      toolbar && typeof MutationObserver !== "undefined" ? new MutationObserver(apply) : null;
    if (toolbar) movement?.observe(toolbar, { attributes: true, attributeFilter: ["style"] });
    return () => {
      observer.disconnect();
      movement?.disconnect();
    };
  }, [transform, paneWidth, paneHeight]);

  return (
    <div ref={ref} className="nf-viewport-clamp">
      {children}
    </div>
  );
}
