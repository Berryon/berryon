import type { Editor, TLShapeId } from "tldraw";
import { env } from "@/env";

const PANEL_GAP = 16;
const INSETS = { top: 96, right: 16, bottom: 100, left: 16 };
const DEFAULT_PANEL = { w: 620, h: 230 };

interface Size {
  w: number;
  h: number;
}

export function getRevealCamera({
  camera,
  card,
  viewport,
  panel,
  covered = { left: 0, right: 0 },
}: {
  camera: { x: number; y: number; z: number };
  card: Size & { x: number; y: number };
  viewport: Size;
  panel: Size;
  covered?: { left: number; right: number };
}): { x: number; y: number; z: number } | null {
  const minX = INSETS.left + covered.left;
  const maxX = viewport.w - INSETS.right - covered.right;
  const areaWidth = maxX - minX;
  const areaHeight = viewport.h - INSETS.top - INSETS.bottom;
  const roomForCard = areaHeight - PANEL_GAP - panel.h;
  if (roomForCard <= 0 || areaWidth <= 0) return null;

  const z = Math.min(camera.z, roomForCard / card.h, areaWidth / card.w);
  const width = Math.max(card.w * z, Math.min(panel.w, areaWidth));
  const height = card.h * z + PANEL_GAP + panel.h;
  const clamp = (value: number, min: number, max: number) =>
    max < min ? (min + max) / 2 : Math.min(max, Math.max(min, value));
  const zoomed = z < camera.z;
  const centerX = clamp(
    zoomed ? minX + areaWidth / 2 : (card.x + card.w / 2 + camera.x) * z,
    minX + width / 2,
    maxX - width / 2,
  );
  const top = clamp(
    zoomed ? INSETS.top : (card.y + camera.y) * z,
    INSETS.top,
    viewport.h - INSETS.bottom - height,
  );
  const next = { x: centerX / z - card.x - card.w / 2, y: top / z - card.y, z };
  const moved =
    zoomed || Math.abs(next.x - camera.x) * z > 1 || Math.abs(next.y - camera.y) * z > 1;
  return moved ? next : null;
}

export function getDockedPanelCover() {
  if (typeof document === "undefined") return { left: 0, right: 0 };
  const dock = document.querySelector<HTMLElement>("[data-agent-panel]");
  const rect = dock?.getBoundingClientRect();
  const right = dock?.dataset.agentPanel === "right";
  return {
    left: rect && !right ? rect.right : 0,
    right: rect && right ? window.innerWidth - rect.left : 0,
  };
}

export function revealGenerationCard(
  editor: Editor,
  shapeId: TLShapeId,
  enabled = env.VITE_SELF_HOST_MODE,
) {
  if (!enabled) return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const card = editor.getShapePageBounds(shapeId);
      if (!card || editor.getOnlySelectedShapeId() !== shapeId) return;
      const element = document.querySelector<HTMLElement>("[data-canvas-composer]");
      const next = getRevealCamera({
        camera: editor.getCamera(),
        card,
        viewport: editor.getViewportScreenBounds(),
        panel: element ? { w: element.offsetWidth, h: element.offsetHeight } : DEFAULT_PANEL,
        covered: getDockedPanelCover(),
      });
      if (next) editor.setCamera(next, { animation: { duration: 200 } });
    }),
  );
}
