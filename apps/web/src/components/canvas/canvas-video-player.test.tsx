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
        src: "https://media.berryon.ai/video.mp4",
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
  assert.equal(video?.getAttribute("src"), "https://media.berryon.ai/video.mp4");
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
    container.querySelector('[data-video-controls] button[aria-label="View larger"]') as Element,
  );
  fireEvent.doubleClick(section);
  assert.equal(fullscreen, 1);
  assert.equal(doubleClicked, 1);
});

test("inline content clicks never change playback while preview content toggles", () => {
  const inline = renderPlayer();
  fireEvent.click(inline.container.querySelector('button[aria-label="Play video"]') as Element);
  fireEvent.click(inline.container.querySelector("video") as Element);
  assert.equal(getPlayer(inline.container).getAttribute("data-playing"), "true");
  cleanup();
  const preview = renderPlayer({ variant: "preview" });
  fireEvent.click(preview.container.querySelector("video") as Element);
  assert.equal(getPlayer(preview.container).getAttribute("data-playing"), "true");
  fireEvent.click(preview.container.querySelector("video") as Element);
  assert.equal(getPlayer(preview.container).getAttribute("data-playing"), null);
});

test("preview restores sound and position after metadata without resetting on time updates", () => {
  const { container } = renderPlayer({
    initialPlayback: {
      playing: false,
      currentTime: 12,
      duration: 30,
      muted: false,
      volume: 0.4,
    },
  });
  const video = container.querySelector("video") as HTMLVideoElement;
  Object.defineProperty(video, "duration", { configurable: true, value: 30 });
  fireEvent.loadedMetadata(video);
  assert.equal(video.currentTime, 12);
  assert.equal(video.muted, false);
  assert.equal(video.volume, 0.4);
  assert.equal(played, 0);
  video.currentTime = 18;
  fireEvent.timeUpdate(video);
  assert.equal(video.currentTime, 18);
});

test("player handles read the media element and restore a paused final frame", () => {
  const playerRef = React.createRef<import("./canvas-media-session").CanvasPlayerHandle>();
  const { container } = renderPlayer({ playerRef });
  const video = container.querySelector("video") as HTMLVideoElement;
  Object.defineProperty(video, "duration", { configurable: true, value: 30 });
  Object.defineProperty(video, "readyState", { configurable: true, value: 1 });
  fireEvent.loadedMetadata(video);
  video.currentTime = 9.5;
  assert.equal(playerRef.current?.read().currentTime, 9.5);
  React.act(() =>
    playerRef.current?.restore({
      playing: false,
      currentTime: 18,
      duration: 30,
      muted: true,
      volume: 0.5,
    }),
  );
  assert.equal(video.currentTime, 18);
  assert.equal(getPlayer(container).getAttribute("data-playing"), null);
});

test("buffering and loading failures are visible and can be retried", () => {
  const { container } = renderPlayer();
  const video = container.querySelector("video") as HTMLVideoElement;
  fireEvent.waiting(video);
  assert.ok(container.querySelector("[data-video-buffering]"));
  fireEvent.playing(video);
  assert.equal(container.querySelector("[data-video-buffering]"), null);
  fireEvent.error(video);
  assert.equal(getPlayer(container).getAttribute("data-failed"), "true");
});

test("volume popup stays inside the fullscreen player and changes actual media volume", () => {
  const { container } = renderPlayer({ variant: "preview" });
  fireEvent.click(screen.getByRole("button", { name: "Volume" }));
  const volume = screen.getByRole("slider", { name: "Volume" });
  assert.equal(getPlayer(container).contains(volume), true);
  fireEvent.change(volume, { target: { value: "0.25" } });
  assert.equal((container.querySelector("video") as HTMLVideoElement).volume, 0.25);
});

test("sound changes made while metadata is loading survive metadata arrival", () => {
  const { container } = renderPlayer({ variant: "preview" });
  fireEvent.click(screen.getByRole("button", { name: "Volume" }));
  fireEvent.change(screen.getByRole("slider", { name: "Volume" }), { target: { value: "0.25" } });
  const video = container.querySelector("video") as HTMLVideoElement;
  Object.defineProperty(video, "duration", { configurable: true, value: 30 });
  fireEvent.loadedMetadata(video);
  assert.equal(video.volume, 0.25);
  assert.equal(video.muted, false);
});

test("a rejected play request leaves a retryable paused player", async () => {
  const { container } = renderPlayer();
  const video = container.querySelector("video") as HTMLVideoElement;
  video.play = () => Promise.reject(new Error("Playback denied"));
  await React.act(async () => {
    fireEvent.click(container.querySelector("button") as Element);
  });
  assert.equal(getPlayer(container).hasAttribute("data-playing"), false);
  assert.ok(container.querySelector('button[aria-label="Play video"]'));
});

test("a late rejection after changing source does not pause the replacement", async () => {
  let rejectOld: (reason: Error) => void = () => {};
  const view = renderPlayer();
  const oldVideo = view.container.querySelector("video") as HTMLVideoElement;
  oldVideo.play = () =>
    new Promise<void>((_, reject) => {
      rejectOld = reject;
    });
  fireEvent.click(view.container.querySelector("button") as Element);
  view.rerender(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(CanvasVideoPlayer, { src: "blob:new", label: "New" }),
    ),
  );
  fireEvent.click(view.container.querySelector("button") as Element);
  await React.act(async () => {
    rejectOld(new Error("Old request denied"));
  });
  assert.equal(getPlayer(view.container).getAttribute("data-playing"), "true");
  assert.equal(view.container.querySelector("video")?.getAttribute("src"), "blob:new");
});

test("compact selected videos expose one play button without overlapping the control bar", () => {
  const { container } = renderPlayer({ compact: true, selected: true });
  assert.equal(container.querySelectorAll('button[aria-label="Play video"]').length, 1);
});

test("center play control never forwards canvas keyboard or pointer gestures", () => {
  const { container } = renderPlayer();
  let events = 0;
  const record = () => {
    events++;
  };
  const types = ["keydown", "pointerdown", "pointerup", "dblclick"];
  for (const type of types) window.addEventListener(type, record);
  const play = container.querySelector("button") as HTMLButtonElement;
  fireEvent.keyDown(play, { key: "Delete" });
  fireEvent.pointerDown(play);
  fireEvent.pointerUp(play);
  fireEvent.doubleClick(play);
  for (const type of types) window.removeEventListener(type, record);
  assert.equal(events, 0);
});

test("a rejected fullscreen request keeps preview controls usable without a false fullscreen state", async () => {
  const original = Object.getOwnPropertyDescriptor(document.documentElement, "requestFullscreen");
  Object.defineProperty(document.documentElement, "requestFullscreen", {
    configurable: true,
    value: () => Promise.reject(new Error("Fullscreen denied")),
  });
  try {
    const { container } = renderPlayer({ variant: "preview" });
    const section = getPlayer(container);
    section.requestFullscreen = () => Promise.reject(new Error("Fullscreen denied"));
    await React.act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Play full screen" }));
    });
    assert.ok(screen.getByRole("button", { name: "Play full screen" }));
    assert.equal(screen.queryByRole("button", { name: "Exit full screen" }), null);
    const video = container.querySelector("video") as HTMLVideoElement;
    fireEvent.click(video);
    assert.equal(section.getAttribute("data-playing"), "true");
    fireEvent.click(video);
    assert.equal(section.hasAttribute("data-playing"), false);
    fireEvent.change(screen.getByRole("slider", { name: "Seek video" }), {
      target: { value: "5" },
    });
    assert.equal(video.currentTime, 5);
  } finally {
    if (original) Object.defineProperty(document.documentElement, "requestFullscreen", original);
    else Reflect.deleteProperty(document.documentElement, "requestFullscreen");
  }
});

test("unsupported fullscreen hides only that action and leaves playback and seeking usable", () => {
  const original = Object.getOwnPropertyDescriptor(document.documentElement, "requestFullscreen");
  Object.defineProperty(document.documentElement, "requestFullscreen", {
    configurable: true,
    value: undefined,
  });
  try {
    const { container } = renderPlayer({ variant: "preview" });
    assert.equal(screen.queryByRole("button", { name: "Play full screen" }), null);
    const video = container.querySelector("video") as HTMLVideoElement;
    fireEvent.click(video);
    assert.equal(getPlayer(container).getAttribute("data-playing"), "true");
    fireEvent.change(screen.getByRole("slider", { name: "Seek video" }), {
      target: { value: "5" },
    });
    assert.equal(video.currentTime, 5);
  } finally {
    if (original) Object.defineProperty(document.documentElement, "requestFullscreen", original);
    else Reflect.deleteProperty(document.documentElement, "requestFullscreen");
  }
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
