import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { canvas: canvasEn } = await import("@/locales/en/canvas");
const { CanvasVideoPlayer } = await import("./canvas-video-player");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "canvas",
  resources: { en: { canvas: canvasEn } },
});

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
      React.createElement(CanvasVideoPlayer, {
        src: "https://media.berryon.art/video.mp4",
        label: "Clip",
        durationHint: 12,
        ...overrides,
      } as never),
    ),
  );
}

function getPlayer(container: HTMLElement) {
  const section = container.querySelector("[data-video-player]") as HTMLElement | null;
  assert.ok(section);
  return section;
}

beforeEach(() => {
  played = 0;
  cleanup();
  installMediaStubs();
});
afterEach(() => cleanup());
after(() => {
  for (const [name, descriptor] of mediaDescriptors) {
    if (descriptor) Object.defineProperty(window.HTMLMediaElement.prototype, name, descriptor);
    else delete (window.HTMLMediaElement.prototype as unknown as Record<string, unknown>)[name];
  }
  dom.restore();
});

test("renders the media element, label and a clickable play button", () => {
  const { container } = renderPlayer();
  const section = getPlayer(container);
  assert.equal(section.getAttribute("aria-label"), "Clip");
  const video = container.querySelector("video");
  assert.equal(video?.getAttribute("src"), "https://media.berryon.art/video.mp4");
  assert.ok(container.querySelector('button[aria-label="Play video"]'));

  fireEvent.click(container.querySelector('button[aria-label="Play video"]') as Element);
  assert.equal(section.getAttribute("data-playing"), "true");
  assert.ok(played >= 1);
});

test("hover reveals the control bar and metadata enables seeking", () => {
  const { container } = renderPlayer();
  const section = getPlayer(container);
  assert.equal(container.querySelector("[data-video-controls]"), null);

  fireEvent.mouseEnter(section);
  const toolbar = container.querySelector("[data-video-controls]");
  assert.ok(toolbar);
  const seek = toolbar.querySelector('input[aria-label="Seek video"]') as HTMLInputElement;
  assert.equal(seek.disabled, false);
  assert.equal(seek.max, "12");

  const video = container.querySelector("video") as HTMLVideoElement;
  Object.defineProperty(video, "duration", { configurable: true, value: 20 });
  fireEvent.loadedMetadata(video);
  assert.equal(seek.max, "20");
});

test("play/pause and mute buttons reflect player state", () => {
  const { container } = renderPlayer();
  const section = getPlayer(container);
  fireEvent.mouseEnter(section);

  fireEvent.click(
    container.querySelector('[data-video-controls] button[aria-label="Play video"]') as Element,
  );
  assert.equal(section.getAttribute("data-playing"), "true");

  fireEvent.click(
    container.querySelector('[data-video-controls] button[aria-label="Pause video"]') as Element,
  );
  assert.equal(section.getAttribute("data-playing"), null);

  fireEvent.click(
    container.querySelector('[data-video-controls] button[aria-label="Unmute video"]') as Element,
  );
  assert.ok(container.querySelector('[data-video-controls] button[aria-label="Mute video"]'));
});

test("fullscreen and double-click callbacks are wired", () => {
  let fullscreen = 0;
  let doubleClicked = 0;
  const { container } = renderPlayer({
    onOpenFullscreen: () => {
      fullscreen += 1;
    },
    onDoubleClick: () => {
      doubleClicked += 1;
    },
  });
  const section = getPlayer(container);
  fireEvent.mouseEnter(section);
  fireEvent.click(
    container.querySelector(
      '[data-video-controls] button[aria-label="View full screen"]',
    ) as Element,
  );
  fireEvent.doubleClick(section);
  assert.equal(fullscreen, 1);
  assert.equal(doubleClicked, 1);
});

test("preview variant supports keyboard play and mute shortcuts", () => {
  const { container } = renderPlayer({ variant: "preview" });
  const section = getPlayer(container);
  fireEvent.keyDown(section, { key: " " });
  assert.equal(section.getAttribute("data-playing"), "true");
  fireEvent.keyDown(section, { key: "m" });
  assert.ok(container.querySelector('button[aria-label="Mute video"]'));
  assert.equal(screen.getByRole("toolbar", { name: "Clip" }) !== null, true);
});
