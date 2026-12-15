import type { CSSProperties } from "react";

/**
 * Geometry of the node canvas chrome, in CSS pixels.
 *
 * The CSS reads these numbers as custom properties on `.node-flow-canvas`, so the docked panels,
 * the film dock and the bottom-left controls are positioned from one place and the layout can be
 * tested without a browser. Every docked surface sits in its own region; nothing floats on top
 * of another surface.
 */
export const NODE_FLOW_CHROME = {
  margin: 16,
  gap: 8,
  topBarHeight: 40,
  /** Widest the top-left header gets (brand, title, switcher, save state). */
  headerWidth: 340,
  /** Tasks + balance + export. */
  topActionsWidth: 320,
  railWidth: 54,
  leftPanelWidth: 340,
  /** The legacy playlist editor is the widest left panel. */
  leftPanelMaxWidth: 400,
  viewportBarWidth: 300,
  barHeight: 40,
  helpSize: 40,
  /** Fixed by minimap-geometry.ts. */
  minimapWidth: 200,
  minimapHeight: 150,
  drawerMin: 220,
  drawerMax: 380,
  drawerRatio: 0.4,
  /** The rail and left panel keep at least this much height before the minimap gives way. */
  columnMin: 200,
  tasksWidth: 380,
  agentWidth: 420,
  pinsMaxWidth: 320,
} as const;

/** Below this width the left panel and popovers may overlay the canvas chrome. */
export const NODE_FLOW_CHROME_MIN_WIDTH = 1024;

export interface NodeFlowChromeLayoutInput {
  width: number;
  height: number;
  filmOpen: boolean;
  minimap: boolean;
}

export interface NodeFlowChromeLayout {
  /** Height of the film area: the collapsed bar or the open drawer. */
  filmHeight: number;
  /** Left edge of the collapsed film bar; the open drawer spans the full width. */
  filmLeft: number;
  /** Distance from the bottom edge to the viewport bar. */
  viewportBottom: number;
  minimapVisible: boolean;
  minimapBottom: number;
  /** Top edge of the rail / left-panel column. */
  columnTop: number;
  /** Distance from the bottom edge to the bottom of the rail / left-panel column. */
  columnBottom: number;
  /** Distance from the bottom edge to the top of the film area plus one gap. */
  aboveFilm: number;
}

/** Stack the header and footer controls on very narrow screens. */
export function computeNodeFlowChromeLayout({
  width,
  height,
  filmOpen,
  minimap,
}: NodeFlowChromeLayoutInput): NodeFlowChromeLayout {
  const c = NODE_FLOW_CHROME;
  const stacked = width < 620;
  const extraRow = stacked ? c.barHeight + c.gap : 0;
  const columnTop = c.margin + c.topBarHeight + c.gap + extraRow;
  const preferred = Math.round(
    Math.min(c.drawerMax, Math.max(c.drawerMin, height * c.drawerRatio)),
  );
  const minimapSpace = c.minimapHeight + c.gap;
  const columnBottomFor = (drawer: number, withMinimap: boolean) =>
    (filmOpen ? c.margin + drawer + c.gap : c.margin + extraRow) +
    c.barHeight +
    c.gap +
    (withMinimap ? minimapSpace : 0);
  const columnHeight = (drawer: number, withMinimap: boolean) =>
    height - columnTop - columnBottomFor(drawer, withMinimap);

  let drawer = preferred;
  let minimapVisible = minimap;
  if (filmOpen) {
    const shortfall = c.columnMin - columnHeight(drawer, minimapVisible);
    if (shortfall > 0) drawer = Math.max(c.drawerMin, drawer - shortfall);
    // A short window cannot fit the drawer, the viewport bar, the minimap and the rail.
    if (minimapVisible && columnHeight(drawer, true) < c.columnMin) {
      minimapVisible = false;
      drawer = preferred;
      const rest = c.columnMin - columnHeight(drawer, false);
      if (rest > 0) drawer = Math.max(c.drawerMin, drawer - rest);
    }
  }
  const filmHeight = filmOpen ? drawer : c.barHeight;
  const viewportBottom = filmOpen ? c.margin + drawer + c.gap : c.margin + extraRow;
  return {
    filmHeight,
    filmLeft: stacked
      ? c.margin
      : c.margin + (width < 1024 ? 210 : c.viewportBarWidth) + c.gap + c.helpSize + c.gap,
    viewportBottom,
    minimapVisible,
    minimapBottom: viewportBottom + c.barHeight + c.gap,
    columnTop,
    columnBottom: columnBottomFor(drawer, minimapVisible),
    aboveFilm: c.margin + filmHeight + c.gap,
  };
}

/** CSS custom properties consumed by workbench.css, film-dock.css and the panel roots. */
export function nodeFlowChromeStyle(layout: NodeFlowChromeLayout): CSSProperties {
  return {
    "--nf-film-height": `${layout.filmHeight}px`,
    "--nf-film-left": `${layout.filmLeft}px`,
    "--nf-viewport-bottom": `${layout.viewportBottom}px`,
    "--nf-minimap-bottom": `${layout.minimapBottom}px`,
    "--nf-column-top": `${layout.columnTop}px`,
    "--nf-column-bottom": `${layout.columnBottom}px`,
    "--nf-above-film": `${layout.aboveFilm}px`,
    "--nf-left-panel-width": `${NODE_FLOW_CHROME.leftPanelWidth}px`,
  } as CSSProperties;
}

export interface NodeFlowChromeRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface NodeFlowChromeRectsInput extends NodeFlowChromeLayoutInput {
  /** The left panel column is occupied by a panel or the add menu. */
  leftPanel: boolean;
  tasks: boolean;
  agent: boolean;
  pins: boolean;
}

/**
 * Screen rectangles of every visible chrome surface for one state, used by the layout tests.
 * Mirrors the CSS in workbench.css / film-dock.css; keep the two in step.
 */
export function nodeFlowChromeRects(
  input: NodeFlowChromeRectsInput,
): Record<string, NodeFlowChromeRect> {
  const c = NODE_FLOW_CHROME;
  const layout = computeNodeFlowChromeLayout(input);
  const { width: w, height: h } = input;
  const fromBottom = (bottom: number, size: number) => ({
    top: h - bottom - size,
    bottom: h - bottom,
  });
  const rects: Record<string, NodeFlowChromeRect> = {
    header: {
      left: c.margin,
      top: c.margin,
      right: c.margin + c.headerWidth,
      bottom: c.margin + c.topBarHeight,
    },
    topActions: {
      left: w - c.margin - c.topActionsWidth,
      top: c.margin,
      right: w - c.margin,
      bottom: c.margin + c.topBarHeight,
    },
    viewportBar: {
      left: c.margin,
      right: c.margin + c.viewportBarWidth,
      ...fromBottom(layout.viewportBottom, c.barHeight),
    },
    help: {
      left: c.margin + c.viewportBarWidth + c.gap,
      right: c.margin + c.viewportBarWidth + c.gap + c.helpSize,
      ...fromBottom(layout.viewportBottom, c.barHeight),
    },
    film: {
      left: input.filmOpen ? c.margin : layout.filmLeft,
      right: w - c.margin,
      ...fromBottom(c.margin, layout.filmHeight),
    },
  };
  const columnHeight = h - layout.columnTop - layout.columnBottom;
  const railHeight = Math.min(234, columnHeight);
  const railTop = layout.columnTop + (columnHeight - railHeight) / 2;
  rects.rail = {
    left: c.margin,
    right: c.margin + c.railWidth,
    top: railTop,
    bottom: railTop + railHeight,
  };
  if (layout.minimapVisible && input.minimap)
    rects.minimap = {
      left: c.margin,
      right: c.margin + c.minimapWidth,
      ...fromBottom(layout.minimapBottom, c.minimapHeight),
    };
  if (input.leftPanel)
    rects.leftPanel = {
      left: c.margin + c.railWidth + c.gap,
      right: c.margin + c.railWidth + c.gap + c.leftPanelMaxWidth,
      top: layout.columnTop,
      bottom: h - layout.columnBottom,
    };
  if (input.pins)
    rects.pins = {
      left: w - c.margin - c.pinsMaxWidth,
      right: w - c.margin,
      ...fromBottom(layout.aboveFilm, c.barHeight + 2),
    };
  const sideBottom = h - (layout.aboveFilm + c.barHeight + c.gap);
  if (input.tasks)
    rects.tasks = {
      left: w - c.margin - c.tasksWidth,
      right: w - c.margin,
      top: c.margin + c.topBarHeight + c.gap,
      bottom: sideBottom,
    };
  if (input.agent)
    rects.agent = {
      left: w - c.margin - c.agentWidth,
      right: w - c.margin,
      top: c.margin + c.topBarHeight + c.gap,
      bottom: sideBottom,
    };
  return rects;
}

export function nodeFlowChromeRectsOverlap(a: NodeFlowChromeRect, b: NodeFlowChromeRect) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}
