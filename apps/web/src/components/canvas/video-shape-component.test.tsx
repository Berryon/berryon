import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { TLVideoShape } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { EditorContext, atom, createShapeId, AssetRecordType } = await import("tldraw");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { canvas: {} } } });
const { CanvasMediaProvider } = await import("./canvas-media-preview");
const { BerryonVideoComponent } = await import("./video-shape-component");
afterEach(cleanup);
after(() => dom.restore());

test("moving, resizing, rotating and renaming a playing video preserve its playback", async () => {
  const initial = {
    id: createShapeId("clip"),
    type: "video",
    x: 0,
    y: 0,
    rotation: 0,
    props: { assetId: AssetRecordType.createId("clip"), w: 400, h: 240 },
    meta: {},
  } as TLVideoShape;
  const current = atom("video shape", initial);
  const editor = {
    getShape: () => current.get(),
    getAsset: () => ({
      id: initial.props.assetId,
      type: "video",
      props: { src: "blob:clip", w: 400, h: 240 },
    }),
    resolveAssetUrl: async () => "blob:clip",
    getCulledShapes: () => new Set(),
    on: () => {},
    off: () => {},
    getZoomLevel: () => 1,
    getSelectedShapeIds: () => [initial.id],
    getShapePageBounds: () => ({ x: 0, y: 0, w: 400, h: 240 }),
    pageToScreen: (point: unknown) => point,
    getViewportScreenBounds: () => ({ x: 0, y: 0, w: 800, h: 600 }),
    getInstanceState: () => ({ isCoarsePointer: false }),
  };
  const tree = (shape: TLVideoShape) =>
    React.createElement(
      EditorContext.Provider,
      { value: editor as never },
      React.createElement(
        CanvasMediaProvider,
        null,
        React.createElement(BerryonVideoComponent, { shape }),
      ),
    );
  const view = render(tree(initial), {
    wrapper: ({ children }) => React.createElement(I18nextProvider, { i18n }, children),
  });
  await waitFor(() => assert.ok(view.container.querySelector("video")));
  const video = view.container.querySelector("video") as HTMLVideoElement;
  Object.defineProperty(video, "readyState", { configurable: true, value: 1 });
  Object.defineProperty(video, "duration", { configurable: true, value: 30 });
  Object.defineProperty(video, "paused", { configurable: true, writable: true, value: true });
  const setPaused = (value: boolean) => Object.defineProperty(video, "paused", { value });
  video.play = async () => {
    setPaused(false);
  };
  video.pause = () => {
    setPaused(true);
  };
  fireEvent.loadedMetadata(video);
  video.currentTime = 12;
  fireEvent.click(
    view.container.querySelector(
      '[data-video-controls] button[aria-label="videoPreview.play"]',
    ) as Element,
  );
  assert.equal(video.paused, false);
  for (const update of [
    { x: 80, y: 30 },
    { props: { ...initial.props, w: 450 } },
    { rotation: 0.25 },
    { meta: { name: "Renamed clip" } },
  ]) {
    await React.act(async () => {
      const next = { ...current.get(), ...update };
      current.set(next);
      view.rerender(tree(next));
    });
    assert.equal(video.paused, false, `playback after ${Object.keys(update).join(", ")}`);
    assert.equal(video.currentTime, 12);
  }
  view.unmount();
  assert.equal(video.paused, true);
});
