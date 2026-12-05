import { handleEmbeddedCanvasWheel } from "@/lib/canvas-embedded-wheel";

export function nodeFlowWheelGuard(element: HTMLElement | null) {
  if (!element) return;
  const handleWheel = (event: WheelEvent) =>
    handleEmbeddedCanvasWheel(element, event, { interactive: true });
  element.addEventListener("wheel", handleWheel, { passive: false });
  return () => element.removeEventListener("wheel", handleWheel);
}
