import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

type Point = { x: number; y: number };
type Element = {
  type: unknown;
  props: { children?: unknown; title?: string; onClick?: () => void };
};

function zoomHarness() {
  const screen = { x: 145, y: 65, w: 800, h: 600 };
  let camera = { x: -120, y: 40, z: 1 };
  let animationDuration = 0;
  let cursor = 0;
  const state: unknown[] = [];
  const center = () => ({
    x: -camera.x + screen.w / (2 * camera.z),
    y: -camera.y + screen.h / (2 * camera.z),
  });
  const editor = {
    getCurrentToolId: () => "select",
    getZoomLevel: () => camera.z,
    getViewportScreenCenter: () => ({ x: screen.w / 2, y: screen.h / 2 }),
    getViewportPageBounds: () => ({
      center: center(),
      w: screen.w / camera.z,
      h: screen.h / camera.z,
    }),
    screenToPage: (point: Point) => ({
      x: (point.x - screen.x) / camera.z - camera.x,
      y: (point.y - screen.y) / camera.z - camera.y,
    }),
    setCamera(next: typeof camera, options: { animation: { duration: number } }) {
      camera = next;
      animationDuration = options.animation.duration;
    },
    zoomToBounds(
      bounds: { center: Point; w: number; h: number },
      options: { targetZoom: number; animation: { duration: number } },
    ) {
      const fit = Math.min((screen.w - 128) / bounds.w, (screen.h - 128) / bounds.h);
      const z = Math.min(options.targetZoom, fit);
      this.setCamera(
        { x: screen.w / (2 * z) - bounds.center.x, y: screen.h / (2 * z) - bounds.center.y, z },
        options,
      );
    },
  };
  const module = { exports: {} as { CanvasNavigationPanel: () => Element } };
  const source = readFileSync(new URL("./canvas-navigation-panel.tsx", import.meta.url), "utf8");
  const code = transformSync(source, {
    loader: "tsx",
    format: "cjs",
    jsx: "automatic",
    target: "es2022",
  }).code;
  const jsx = (type: unknown, props: Element["props"]) => ({ type, props });
  runInNewContext(code, {
    module,
    localStorage: { getItem: () => "false" },
    require(name: string) {
      if (name === "react")
        return {
          useState(initial: unknown) {
            const index = cursor++;
            if (!(index in state))
              state[index] = typeof initial === "function" ? (initial as () => unknown)() : initial;
            return [
              state[index],
              (next: unknown) => {
                state[index] =
                  typeof next === "function"
                    ? (next as (value: unknown) => unknown)(state[index])
                    : next;
              },
            ];
          },
          useEffect: () => {},
          useMemo: (fn: () => unknown) => fn(),
          useRef: () => ({ current: null }),
        };
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: Symbol("fragment") };
      if (name === "tldraw")
        return {
          useEditor: () => editor,
          useActions: () => ({}),
          useCanUndo: () => false,
          useCanRedo: () => false,
          useReadonly: () => true,
          useBreakpoint: () => 2,
          PORTRAIT_BREAKPOINT: { MOBILE: 1, TABLET: 2 },
          useValue: (_name: string, get: () => unknown) => get(),
        };
      if (name === "react-i18next") return { useTranslation: () => ({ t: (key: string) => key }) };
      if (name === "@/stores/use-agent-store")
        return {
          useAgentStore: (select: (state: { isOpen: boolean }) => unknown) =>
            select({ isOpen: false }),
        };
      if (name === "@/stores/use-canvas-rail-store")
        return {
          useCanvasRailStore: (
            select: (state: { rightDrawer: null; toggleRightDrawer: () => void }) => unknown,
          ) => select({ rightDrawer: null, toggleRightDrawer: () => {} }),
        };
      if (name === "@/stores/use-generation-task-store")
        return {
          selectActiveGenerationCount: () => 0,
          useGenerationTaskStore: (select: (state: unknown) => unknown) => select({}),
        };
      if (name === "@/lib/canvas-color-utils")
        return {
          hexToHsv: () => ({ h: 0, s: 0, v: 0 }),
          hsvToHex: () => "#000000",
          normalizeHexColor: (value: string) => value,
        };
      if (name === "./canvas-background-themes")
        return {
          useCanvasBackgroundTheme: () => ({
            themeId: "default",
            customHex: "#000000",
            setThemeId: () => {},
            setCustomHex: () => {},
          }),
          CANVAS_BACKGROUND_THEMES: [],
          CUSTOM_CANVAS_BACKGROUND_ID: "custom",
        };
      if (name === "@/lib/utils") return { cn: () => "" };
      return {};
    },
  });
  const render = () => {
    cursor = 0;
    return module.exports.CanvasNavigationPanel();
  };
  const find = (node: unknown, predicate: (element: Element) => boolean): Element | undefined => {
    if (Array.isArray(node)) {
      for (const child of node) {
        const found = find(child, predicate);
        if (found) return found;
      }
      return;
    }
    if (!node || typeof node !== "object" || !("props" in node)) return;
    const element = node as Element;
    return predicate(element) ? element : find(element.props.children, predicate);
  };
  const click = (predicate: (element: Element) => boolean) => {
    const target = find(render(), predicate);
    assert.ok(target?.props.onClick);
    target.props.onClick();
  };
  return {
    get camera() {
      return camera;
    },
    get animationDuration() {
      return animationDuration;
    },
    center,
    preset(percent: number) {
      click((element) => element.props.title === "nav.zoomOptions");
      click(
        (element) =>
          element.type === "button" &&
          Array.isArray(element.props.children) &&
          element.props.children.join("") === `${percent}%`,
      );
    },
    step(direction: "in" | "out") {
      click((element) => element.props.title === `nav.zoom${direction === "in" ? "In" : "Out"}`);
    },
    seedZoom(z: number) {
      camera = { x: -35, y: 62, z };
    },
  };
}

function assertPoint(actual: Point, expected: Point) {
  assert.ok(Math.abs(actual.x - expected.x) < 1e-9);
  assert.ok(Math.abs(actual.y - expected.y) < 1e-9);
}

test("zoom presets set exact ratios and preserve the page center with an offset viewport", () => {
  const panel = zoomHarness();
  const pageCenter = panel.center();
  for (const percent of [25, 50, 200, 100]) {
    panel.preset(percent);
    assert.equal(panel.camera.z, percent / 100);
    assertPoint(panel.center(), pageCenter);
    assert.equal(panel.animationDuration, 180);
  }
});

test("zoom buttons share center-preserving zoom and clamp to 10% through 800%", () => {
  const panel = zoomHarness();
  panel.seedZoom(7.99);
  const upperCenter = panel.center();
  panel.step("in");
  assert.equal(panel.camera.z, 8);
  assertPoint(panel.center(), upperCenter);
  panel.seedZoom(0.101);
  const lowerCenter = panel.center();
  panel.step("out");
  assert.equal(panel.camera.z, 0.1);
  assertPoint(panel.center(), lowerCenter);
  assert.equal(panel.animationDuration, 180);
});
