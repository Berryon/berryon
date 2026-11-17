import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { CanvasPlaybackSnapshot } from "./canvas-media-session";

const dom = installDomTestGlobals();
const React = await import("react");
const { render, cleanup, fireEvent } = await import("@testing-library/react");
const { EditorContext } = await import("tldraw");
const { createInstance } = await import("i18next");
const { initReactI18next } = await import("react-i18next");
await createInstance().use(initReactI18next).init({ lng: "en", resources: {} });
const { VideoPreviewDialog } = await import("./video-preview-dialog");
afterEach(async () => {
  cleanup();
  await new Promise((resolve) => setTimeout(resolve, 0));
});
after(() => dom.restore());

test("closing samples the exact media time even between timeupdate events", () => {
  const editor = {
    menus: { addOpenMenu() {}, deleteOpenMenu() {} },
    getContainer: () => document.body,
  };
  let latest: CanvasPlaybackSnapshot | undefined;
  let closed = false;
  const view = render(
    React.createElement(
      EditorContext.Provider,
      { value: editor as never },
      React.createElement(VideoPreviewDialog, {
        src: "blob:clip",
        label: "Clip",
        onClose: () => {
          closed = true;
        },
        onPlaybackChange: (state) => {
          latest = state;
        },
        initialPlayback: {
          currentTime: 12,
          duration: 30,
          muted: false,
          volume: 0.4,
          playing: false,
        },
      }),
    ),
  );
  const video = document.querySelector("video") as HTMLVideoElement;
  Object.defineProperty(video, "duration", { value: 30 });
  fireEvent.loadedMetadata(video);
  assert.equal(video.currentTime, 12);
  video.currentTime = 18.25;
  fireEvent.click(view.getByRole("button", { name: "mediaPreview.back" }));
  assert.equal(closed, true);
  assert.equal(latest?.currentTime, 18.25);
  assert.equal(latest?.volume, 0.4);
  assert.equal(latest?.playing, false);
});
