import type { Editor, TLShapeId } from "tldraw";
import {
  CURSOR_KEYS,
  type CursorKey,
  type CursorTarget,
  DEMO_MEDIA,
  easeInOut,
  progress,
} from "./home-demo-script";

interface Point {
  x: number;
  y: number;
}

/** Resolve a cursor target to stage-local CSS pixels (unscaled). */
function resolve(root: HTMLElement, editor: Editor, target: CursorTarget): Point | null {
  const rootRect = root.getBoundingClientRect();
  const scale = rootRect.width / root.offsetWidth || 1;
  if (target.kind === "stage") return { x: target.x, y: target.y };
  if (target.kind === "page") {
    const screen = editor.pageToScreen({ x: target.x, y: target.y });
    return { x: (screen.x - rootRect.left) / scale, y: (screen.y - rootRect.top) / scale };
  }
  if (target.kind === "dom") {
    const element = root.querySelector(target.selector);
    if (!element) return null;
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
  const screen = editor.pageToScreen({
    x: bounds.x + bounds.w * (target.fx ?? 0.5),
    y: bounds.y + bounds.h * (target.fy ?? 0.5),
  });
  return { x: (screen.x - rootRect.left) / scale, y: (screen.y - rootRect.top) / scale };
}

const lastPoints = new WeakMap<CursorKey, Point>();

function pointFor(root: HTMLElement, editor: Editor, key: CursorKey): Point {
  const point = resolve(root, editor, key.target);
  // Targets can vanish (a button swaps state); hold the last place they were seen.
  if (point) lastPoints.set(key, point);
  return point ?? lastPoints.get(key) ?? { x: 0, y: 0 };
}

export function HomeDemoCursor({
  root,
  editor,
  t,
}: {
  root: HTMLElement;
  editor: Editor;
  t: number;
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

  const clickAge = current.click && t >= current.at ? t - current.at : Number.POSITIVE_INFINITY;
  const pressed = clickAge < 160;
  const ripple = clickAge < 450 ? clickAge / 450 : null;

  return (
    <div className="pointer-events-none absolute inset-0 z-[400]" aria-hidden>
      <div
        className="absolute top-0 left-0"
        style={{ transform: `translate(${point.x}px, ${point.y}px)` }}
      >
        {ripple !== null ? (
          <span
            className="absolute rounded-full border-2 border-primary"
            style={{
              left: -18,
              top: -18,
              width: 36,
              height: 36,
              opacity: 1 - ripple,
              transform: `scale(${0.4 + ripple * 0.9})`,
            }}
          />
        ) : null}
        {dragging ? (
          <img
            src={DEMO_MEDIA.product}
            alt=""
            className="absolute max-w-none rounded-lg border border-white/20 shadow-2xl"
            style={{ left: 10, top: 14, width: 96, height: 96, opacity: 0.92 }}
          />
        ) : null}
        <svg
          aria-hidden
          width="22"
          height="22"
          viewBox="0 0 24 24"
          className="drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
          style={{
            transform: `translate(-3px, -2px) scale(${pressed ? 0.86 : 1})`,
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
    </div>
  );
}
