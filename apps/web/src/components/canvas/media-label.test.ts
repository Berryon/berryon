import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

const mediaLabelSource = readFileSync(resolve(import.meta.dirname, "./media-label.tsx"), "utf8");
const imageShapeSource = readFileSync(
  resolve(import.meta.dirname, "../../lib/image-shape-util.tsx"),
  "utf8",
);
const videoShapeSource = readFileSync(
  resolve(import.meta.dirname, "../../lib/video-shape-util.tsx"),
  "utf8",
);
const mediaLabelCode = transformSync(mediaLabelSource, {
  loader: "tsx",
  format: "cjs",
  jsx: "automatic",
  target: "es2022",
}).code;

interface JsxNode {
  type: unknown;
  props: Record<string, unknown>;
}

function createMediaLabelRuntime(readonly = false) {
  let calls: string[] = [];
  const hook = (name: string, value: unknown) => {
    calls.push(name);
    return value;
  };
  const module = { exports: {} as { MediaLabel: (props: unknown) => unknown } };
  const jsx = (type: unknown, props: Record<string, unknown>): JsxNode => ({ type, props });
  runInNewContext(mediaLabelCode, {
    module,
    require: (name: string) => {
      if (name === "react")
        return {
          memo: (component: unknown) => component,
          useState: (value: unknown) => hook("state", [value, () => {}]),
          useRef: () => hook("ref", { current: null }),
          useEffect: () => hook("effect", undefined),
          useCallback: (fn: unknown) => hook("callback", fn),
        };
      if (name === "tldraw")
        return {
          useEditor: () => hook("editor", {}),
          useReadonly: () => hook("readonly", readonly),
          useValue: (label: string) => hook(label, label === "label zoom" ? 1 : false),
        };
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
      return {};
    },
  });
  return {
    MediaLabel: module.exports.MediaLabel,
    resetCalls: () => {
      calls = [];
    },
    getCalls: () => [...calls],
  };
}

test("media label accepts a formal model display name", () => {
  assert.match(mediaLabelSource, /modelId\?: string \| null/);
  assert.match(mediaLabelSource, /modelName\?: string \| null/);
  assert.match(mediaLabelSource, /getModelDisplayName\(normalizedModelId\)/);
});

test("media label keeps model information on the right at CSS zoom-invariant scale without per-zoom re-renders or backdrop-filter", () => {
  assert.match(mediaLabelSource, /justify-between/);
  assert.match(mediaLabelSource, /--canvas-inv-zoom/);
  assert.match(mediaLabelSource, /style=\{\{ fontSize: FONT_SIZE/);
  assert.match(mediaLabelSource, /zIndex: 2/);
  assert.doesNotMatch(mediaLabelSource, /editor\.getZoomLevel/);
  assert.doesNotMatch(mediaLabelSource, /backdropFilter/);
});

test("media label renders model information as a compact badge with an icon", () => {
  assert.match(mediaLabelSource, /getModelIcon/);
  assert.match(mediaLabelSource, /ModelIcon/);
  assert.match(mediaLabelSource, /MODEL_ICON_SIZE = "calc\(10px \* var\(--canvas-inv-zoom, 1\)\)"/);
  assert.match(mediaLabelSource, /aria-hidden="true"/);
  assert.match(
    mediaLabelSource,
    /border: modelLabel \? "1px solid hsl\(var\(--border\) \/ 0\.32\)"/,
  );
  assert.doesNotMatch(mediaLabelSource, /boxShadow/);
});

test("image and video shapes pass model metadata into the media label", () => {
  assert.match(imageShapeSource, /modelId=\{meta\?\.modelId\}/);
  assert.match(imageShapeSource, /modelName=\{meta\?\.modelName\}/);
  assert.match(videoShapeSource, /modelId=\{meta\?\.modelId\}/);
  assert.match(videoShapeSource, /modelName=\{meta\?\.modelName\}/);
});

test("media label keeps hook order when a name appears or disappears", () => {
  const runtime = createMediaLabelRuntime();
  const render = (name: string) => {
    runtime.resetCalls();
    const result = runtime.MediaLabel({ shapeId: "shape:test", name, type: "image" });
    return { result, hooks: runtime.getCalls() };
  };
  const hidden = render("");
  const visible = render("Image");
  assert.equal(hidden.result, null);
  assert.notEqual(visible.result, null);
  assert.ok(visible.hooks.length > 0);
  assert.deepEqual(hidden.hooks, visible.hooks);
  assert.deepEqual(render("").hooks, visible.hooks);
});

test("read-only media labels do not expose the rename interaction", () => {
  const runtime = createMediaLabelRuntime(true);
  let renameCount = 0;
  const rendered = runtime.MediaLabel({
    shapeId: "shape:test",
    name: "Image",
    type: "image",
    onRename: () => {
      renameCount += 1;
    },
  }) as JsxNode;

  assert.equal(rendered.type, "div");
  assert.equal(rendered.props.onDoubleClick, undefined);
  assert.equal(renameCount, 0);
});
