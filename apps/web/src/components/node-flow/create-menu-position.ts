import { useLayoutEffect, useState } from "react";

export function getCreateMenuPosition(
  anchor: { x: number; y: number },
  menu: { offsetWidth: number; offsetHeight: number },
  viewport: { width: number; height: number },
) {
  const gutter = 12;
  const width = Math.min(menu.offsetWidth, viewport.width - gutter * 2);
  const height = Math.min(menu.offsetHeight, viewport.height - gutter * 2);
  const place = (point: number, size: number, limit: number) => {
    let start = point;
    if (point + size > limit - gutter && point - size >= gutter) start = point - size;
    return Math.max(gutter, Math.min(start, limit - size - gutter));
  };
  const x = place(anchor.x, width, viewport.width);
  const y = place(anchor.y, height, viewport.height);
  const originX = Math.max(0, Math.min(anchor.x - x, width));
  const originY = Math.max(0, Math.min(anchor.y - y, height));
  return { x, y, transformOrigin: `${originX}px ${originY}px` };
}

export function useFlowMenuPosition(point: { x: number; y: number }, content: HTMLElement | null) {
  const [canvasPosition, setCanvasPosition] = useState<ReturnType<typeof getCreateMenuPosition>>();
  useLayoutEffect(() => {
    if (!content) return;
    const element = content;
    const updatePosition = () => {
      const next = getCreateMenuPosition({ x: point.x, y: point.y }, element, {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      setCanvasPosition((current) =>
        current?.x === next.x &&
        current.y === next.y &&
        current.transformOrigin === next.transformOrigin
          ? current
          : next,
      );
    };
    updatePosition();
    const observer = new ResizeObserver(updatePosition);
    observer.observe(element);
    window.addEventListener("resize", updatePosition);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updatePosition);
    };
  }, [content, point.x, point.y]);
  return content ? canvasPosition : undefined;
}
