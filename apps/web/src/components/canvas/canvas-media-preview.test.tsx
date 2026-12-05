import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { TLAssetId, TLShapeId } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { render, cleanup } = await import("@testing-library/react");
const { CanvasMediaProvider, useCanvasMediaPreview } = await import("./canvas-media-preview");
afterEach(cleanup);
after(() => dom.restore());
const target = {
  shapeId: "shape:1" as TLShapeId,
  assetId: "asset:1" as TLAssetId,
  src: "https://example.test/clip.mp4",
  kind: "video" as const,
  label: "Clip",
};
let api: NonNullable<ReturnType<typeof useCanvasMediaPreview>>;
function Probe() {
  const media = useCanvasMediaPreview();
  assert.ok(media);
  api = media;
  return React.createElement("output", null, media.preview?.target.src ?? "closed");
}

test("all entry points replace the one active preview and preserve the final frame", () => {
  render(
    React.createElement(CanvasMediaProvider, { projectKey: "one" }, React.createElement(Probe)),
  );
  let state = { playing: true, currentTime: 12, duration: 30, muted: false, volume: 0.4 };
  api.session.register(target, {
    read: () => ({ ...state }),
    pause: () => {
      state.playing = false;
    },
    restore: (next) => {
      state = next;
    },
  });
  React.act(() => api.openPreview(target));
  assert.equal(api.preview?.initialPlayback.currentTime, 12);
  const first = api.preview;
  assert.ok(first);
  first.playback.current = { ...state, currentTime: 18 };
  React.act(() => api.closePreview());
  assert.equal(state.currentTime, 18);
  assert.equal(state.playing, false);
  React.act(() => api.openPreview({ ...target, src: "https://example.test/second.mp4" }));
  React.act(() => api.openPreview({ ...target, src: "https://example.test/third.mp4" }));
  assert.equal(api.preview?.target.src, "https://example.test/third.mp4");
});

test("changing projects clears playback without remounting provider children", () => {
  let mounts = 0;
  function Child() {
    React.useEffect(() => {
      mounts++;
    }, []);
    return React.createElement(Probe);
  }
  const view = render(
    React.createElement(CanvasMediaProvider, { projectKey: "one" }, React.createElement(Child)),
  );
  const oldSession = api.session;
  React.act(() => api.openPreview(target));
  view.rerender(
    React.createElement(CanvasMediaProvider, { projectKey: "two" }, React.createElement(Child)),
  );
  assert.equal(api.preview, null);
  assert.notEqual(api.session, oldSession);
  assert.equal(mounts, 1);
});

test("closing before metadata keeps the sampled position instead of zero", () => {
  render(React.createElement(CanvasMediaProvider, null, React.createElement(Probe)));
  let state = { playing: true, currentTime: 12, duration: 30, muted: false, volume: 0.4 };
  api.session.register(target, {
    read: () => state,
    pause: () => {},
    restore: (next) => {
      state = next;
    },
  });
  React.act(() => api.openPreview(target));
  React.act(() => api.closePreview());
  assert.equal(state.currentTime, 12);
  assert.equal(state.playing, false);
});
