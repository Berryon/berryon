import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowVideoPlayer } = await import("./video-player");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: string[] = [];
const mediaDescriptors = new Map<string, PropertyDescriptor | undefined>();
let played = 0;

function installMediaStubs() {
  for (const name of ["play", "pause"]) {
    if (!mediaDescriptors.has(name)) {
      mediaDescriptors.set(
        name,
        Object.getOwnPropertyDescriptor(window.HTMLMediaElement.prototype, name),
      );
    }
  }
  Object.defineProperty(window.HTMLMediaElement.prototype, "play", {
    configurable: true,
    value: () => {
      played += 1;
      return Promise.resolve();
    },
  });
  Object.defineProperty(window.HTMLMediaElement.prototype, "pause", {
    configurable: true,
    value: () => {},
  });
}

function renderPlayer(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowVideoPlayer, {
        src: "https://media.berryon.art/video.mp4",
        label: "Clip",
        onOpenFullscreen: () => calls.push("fullscreen"),
        onCaptureFrame: (time: number) => calls.push(`capture:${time}`),
        ...overrides,
      } as never),
    ),
  );
}

function metadata(video: HTMLVideoElement, duration = 12) {
  Object.defineProperty(video, "duration", { configurable: true, value: duration });
  fireEvent.loadedMetadata(video);
}

beforeEach(() => {
  calls.length = 0;
  played = 0;
  cleanup();
  installMediaStubs();
});
afterEach(() => cleanup());
after(() => {
  // Restore the original media methods instead of leaving the stubs behind.
  for (const [name, descriptor] of mediaDescriptors) {
    if (descriptor) Object.defineProperty(window.HTMLMediaElement.prototype, name, descriptor);
    else delete (window.HTMLMediaElement.prototype as unknown as Record<string, unknown>)[name];
  }
  dom.restore();
});

test("renders the labelled player, media element and toolbar", () => {
  const { container } = renderPlayer();
  const section = container.querySelector("section") as HTMLElement;
  assert.equal(section.getAttribute("aria-label"), "Clip");
  const video = container.querySelector("video");
  assert.equal(video?.getAttribute("src"), "https://media.berryon.art/video.mp4");
  assert.equal(video?.getAttribute("aria-label"), "Clip");
  assert.ok(screen.getByRole("toolbar", { name: "Clip" }));
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.videoPlayer.play }) as HTMLButtonElement)
      .disabled,
    false,
  );
});

test("metadata enables the seek bar and the capture button", () => {
  const { container } = renderPlayer();
  const video = container.querySelector("video") as HTMLVideoElement;
  metadata(video);
  const seek = screen.getByRole("slider", {
    name: nodeFlowEn.videoPlayer.seek,
  }) as HTMLInputElement;
  assert.equal(seek.disabled, false);
  assert.equal(seek.max, "12");
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.media.captureFrame }) as HTMLButtonElement)
      .disabled,
    false,
  );
});

test("play and pause toggle the playing state", () => {
  const { container } = renderPlayer();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.videoPlayer.play }));
  assert.equal(container.querySelector("section")?.getAttribute("data-playing"), "true");
  assert.ok(played >= 1);
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.videoPlayer.pause }));
  assert.equal(container.querySelector("section")?.hasAttribute("data-playing"), false);
});

test("mute and volume controls update their state", () => {
  const { container } = renderPlayer();
  // Inline players start muted, so the first toggle offers Unmute.
  assert.equal(container.querySelector("section")?.getAttribute("data-muted"), "true");
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.videoPlayer.unmute }));
  assert.equal(container.querySelector("section")?.hasAttribute("data-muted"), false);
  const volume = screen.getByRole("slider", {
    name: nodeFlowEn.videoPlayer.volume,
  }) as HTMLInputElement;
  fireEvent.change(volume, { target: { value: "0.5" } });
  assert.equal(volume.getAttribute("aria-valuetext"), "50%");
  assert.equal((container.querySelector("video") as HTMLVideoElement).volume, 0.5);
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.videoPlayer.mute }));
  assert.equal(container.querySelector("section")?.getAttribute("data-muted"), "true");
});

test("seek and volume sliders dispatch their pure state transitions", () => {
  const { container } = renderPlayer();
  const video = container.querySelector("video") as HTMLVideoElement;
  metadata(video);
  const seek = screen.getByRole("slider", {
    name: nodeFlowEn.videoPlayer.seek,
  }) as HTMLInputElement;
  fireEvent.change(seek, { target: { value: "6" } });
  assert.equal(video.currentTime, 6);
  assert.match(seek.getAttribute("aria-valuetext") ?? "", /0:06/);
  const volume = screen.getByRole("slider", {
    name: nodeFlowEn.videoPlayer.volume,
  }) as HTMLInputElement;
  fireEvent.change(volume, { target: { value: "0.25" } });
  assert.equal(video.volume, 0.25);
  assert.equal(volume.getAttribute("aria-valuetext"), "25%");
});

test("capture frame passes the current time and fullscreen invokes its callback", () => {
  const { container } = renderPlayer();
  const video = container.querySelector("video") as HTMLVideoElement;
  metadata(video);
  fireEvent.change(screen.getByRole("slider", { name: nodeFlowEn.videoPlayer.seek }), {
    target: { value: "3" },
  });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.media.captureFrame }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.videoPlayer.fullscreen }));
  assert.deepEqual(calls, ["capture:3", "fullscreen"]);
});

test("capture and fullscreen buttons are optional", () => {
  renderPlayer({ onCaptureFrame: undefined, onOpenFullscreen: undefined });
  assert.equal(screen.queryByRole("button", { name: nodeFlowEn.media.captureFrame }), null);
  assert.equal(screen.queryByRole("button", { name: nodeFlowEn.videoPlayer.fullscreen }), null);
});
