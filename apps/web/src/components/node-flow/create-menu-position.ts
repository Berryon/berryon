export function getCreateMenuPosition(
  anchor: { x: number; y: number },
  menu: { offsetWidth: number; scrollHeight: number },
  viewport: { width: number; height: number },
) {
  const gutter = 12;
  const width = Math.min(menu.offsetWidth, viewport.width - gutter * 2);
  const height = Math.min(menu.scrollHeight, viewport.height - gutter * 2);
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
