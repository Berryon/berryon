import type { Editor, TLShapeId } from "tldraw";
import {
  CURSOR_KEYS,
  type CursorKey,
  type CursorTarget,
  DEMO_MEDIA,
  easeInOut,
  easeOut,
  progress,
  SHAPE,
  T,
} from "./home-demo-script";

interface Point {
  x: number;
  y: number;
}

/** How long the dragged file takes to settle into the dropped image. */
const DROP_HANDOFF = 320;
const THUMB = 104;

/**
 * Resolve a cursor target to stage-local CSS pixels. Canvas points go through tldraw's
 * viewport space (relative to the canvas container, which fills the stage), so an outer
 * transform such as the homepage's scale-to-fit never skews them.
 */
function resolve(root: HTMLElement, editor: Editor, target: CursorTarget): Point | null {
  if (target.kind === "stage") return { x: target.x, y: target.y };
  if (target.kind === "page") return editor.pageToViewport({ x: target.x, y: target.y });
  if (target.kind === "dom") {
    const element = root.querySelector(target.selector);
    if (!element) return null;
    const rootRect = root.getBoundingClientRect();
    const scale = rootRect.width / root.offsetWidth || 1;
    const rect = element.getBoundingClientRect();
    return {
      x:
        (rect.left - rootRect.left) / scale +
        Math.min(rect.width / scale / 2, target.dx ?? Number.POSITIVE_INFINITY),
      y: (rect.top - rootRect.top) / scale + rect.height / scale / 2 + (target.dy ?? 0),
    };
  }
  const bounds = editor.getShapePageBounds(target.id as TLShapeId);
  if (!bounds) return null;
  return editor.pageToViewport({
    x: bounds.x + bounds.w * (target.fx ?? 0.5),
    y: bounds.y + bounds.h * (target.fy ?? 0.5),
  });
}

const lastPoints = new WeakMap<CursorKey, Point>();

function pointFor(root: HTMLElement, editor: Editor, key: CursorKey): Point {
  const point = resolve(root, editor, key.target);
  // Targets can vanish (a button swaps state); hold the last place they were seen.
  if (point) lastPoints.set(key, point);
  return point ?? lastPoints.get(key) ?? { x: 0, y: 0 };
}

/** The dropped product image's box in stage pixels, once it exists. */
function productBox(editor: Editor) {
  const bounds = editor.getShapePageBounds(SHAPE.product as TLShapeId);
  if (!bounds) return null;
  const topLeft = editor.pageToViewport({ x: bounds.x, y: bounds.y });
  const zoom = editor.getZoomLevel();
  return { x: topLeft.x, y: topLeft.y, w: bounds.w * zoom, h: bounds.h * zoom };
}

export function HomeDemoCursor({
  root,
  editor,
  t,
  scale = 1,
}: {
  root: HTMLElement;
  editor: Editor;
  t: number;
  scale?: number;
}) {
  let index = 0;
  while (
    index + 1 < CURSOR_KEYS.length &&
    CURSOR_KEYS[index + 1].at - (CURSOR_KEYS[index + 1].move ?? 0) <= t
  ) {
    index += 1;
  }
  const current = CURSOR_KEYS[index];
  let point = pointFor(root, editor, current);
  let dragging = false;
  if (index > 0 && t < current.at) {
    // Travelling from the previous key to this one.
    const previous = pointFor(root, editor, CURSOR_KEYS[index - 1]);
    const k = easeInOut(progress(t, current.at - (current.move ?? 0), current.at));
    point = {
      x: previous.x + (point.x - previous.x) * k,
      y: previous.y + (point.y - previous.y) * k,
    };
    dragging = current.dragging === "product";
  }

  // The click causes the UI change on the same frame; the cursor only dips.
  const pressed = current.click && t >= current.at && t - current.at < 140;

  // The dragged file: follows the cursor, then on drop grows into the image it becomes.
  let thumb: { x: number; y: number; w: number; h: number; opacity: number } | null = null;
  if (dragging) {
    thumb = { x: point.x + 12 * scale, y: point.y + 16 * scale, w: THUMB, h: THUMB, opacity: 0.94 };
  } else if (t >= T.drop && t < T.drop + DROP_HANDOFF) {
    const box = productBox(editor);
    if (box) {
      const k = easeOut(progress(t, T.drop, T.drop + DROP_HANDOFF));
      const from = { x: point.x + 12 * scale, y: point.y + 16 * scale, w: THUMB, h: THUMB };
      thumb = {
        x: from.x + (box.x - from.x) * k,
        y: from.y + (box.y - from.y) * k,
        w: from.w + (box.w - from.w) * k,
        h: from.h + (box.h - from.h) * k,
        opacity: 0.94 * (1 - k),
      };
    }
  }

  const size = 22 * scale;
  return (
    <div className="pointer-events-none absolute inset-0 z-[400]" aria-hidden>
      {thumb ? (
        <img
          src={DEMO_MEDIA.product}
          alt=""
          className="absolute top-0 left-0 max-w-none rounded-lg border border-white/20 object-cover shadow-2xl"
          style={{
            width: thumb.w,
            height: thumb.h,
            opacity: thumb.opacity,
            transform: `translate(${thumb.x}px, ${thumb.y}px)`,
          }}
        />
      ) : null}
      <svg
        aria-hidden
        width={size}
        height={size}
        viewBox="0 0 24 24"
        className="absolute top-0 left-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
        style={{
          transform: `translate(${point.x - 3 * scale}px, ${point.y - 2 * scale}px) scale(${pressed ? 0.88 : 1})`,
          transformOrigin: "3px 2px",
        }}
      >
        <path
          d="M4 2.5v16.2l4.3-4.1 2.7 6.3 2.6-1.1-2.7-6.2h6z"
          fill="white"
          stroke="black"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
