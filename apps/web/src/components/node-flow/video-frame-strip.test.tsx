import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { NodeFlowVideoFramePlan } from "@/lib/node-flow-video-frames";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { VideoFrameStrip } = await import("./video-frame-strip");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: string[] = [];

function slot(role: "first" | "end", edgeId: string, title: string) {
  return {
    role,
    edgeId,
    title,
    media: { id: `media-${edgeId}`, url: `https://img.berryon.art/${edgeId}.png` },
  };
}

const emptyFirstFrame: NodeFlowVideoFramePlan = {
  mode: "first-frame",
  slots: [],
  canAddFirst: true,
  canAddEnd: false,
  canSwap: false,
  maxFrames: 1,
};

const firstOnly: NodeFlowVideoFramePlan = {
  mode: "start-end",
  slots: [slot("first", "edge-1", "Hero")],
  canAddFirst: false,
  canAddEnd: true,
  canSwap: false,
  maxFrames: 2,
};

const bothFrames: NodeFlowVideoFramePlan = {
  mode: "start-end",
  slots: [slot("first", "edge-1", "Hero"), slot("end", "edge-2", "Tail")],
  canAddFirst: false,
  canAddEnd: false,
  canSwap: true,
  maxFrames: 2,
};

function renderStrip(plan: NodeFlowVideoFramePlan, disabled = false) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(VideoFrameStrip, {
        plan,
        disabled,
        onAddFirst: () => calls.push("add-first"),
        onAddEnd: () => calls.push("add-end"),
        onRemove: (edgeId: string) => calls.push(`remove:${edgeId}`),
        onSwap: () => calls.push("swap"),
      }),
    ),
  );
}

function region(container: HTMLElement): HTMLElement {
  const element = container.querySelector("[data-video-frame-count]");
  assert.ok(element);
  return element as HTMLElement;
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("an empty first-frame plan renders the labelled strip and the add-first action", () => {
  const { container } = renderStrip(emptyFirstFrame);
  const strip = region(container);
  assert.equal(strip.getAttribute("aria-label"), nodeFlowEn.video.frames);
  assert.equal(strip.getAttribute("data-video-frame-count"), "0");
  const addFirst = strip.querySelector('[data-video-frame-add="first"]') as HTMLButtonElement;
  assert.ok(addFirst);
  assert.equal(addFirst.getAttribute("aria-label"), nodeFlowEn.video.addFirstFrame);
  assert.equal(addFirst.disabled, false);
  fireEvent.click(addFirst);
  assert.deepEqual(calls, ["add-first"]);
  assert.equal(strip.querySelector('[data-video-frame-add="end"]'), null);
  assert.equal(strip.querySelector('[data-video-frame-action="swap"]'), null);
});

test("a first-only start-end plan shows the filled first frame and the add-end action", () => {
  const { container } = renderStrip(firstOnly);
  const strip = region(container);
  assert.equal(strip.getAttribute("data-video-frame-count"), "1");
  const first = strip.querySelector('[data-frame-role="first"]') as HTMLElement;
  assert.equal(first.getAttribute("data-filled"), "true");
  assert.match(first.querySelector("img")?.getAttribute("src") ?? "", /edge-1\.png/);
  const end = strip.querySelector('[data-frame-role="end"]') as HTMLElement;
  assert.equal(end.getAttribute("data-filled"), "false");
  const addEnd = strip.querySelector('[data-video-frame-add="end"]') as HTMLButtonElement;
  assert.equal(addEnd.getAttribute("aria-label"), nodeFlowEn.video.addEndFrame);
  fireEvent.click(addEnd);
  assert.deepEqual(calls, ["add-end"]);
  assert.equal(strip.querySelector('[data-video-frame-action="swap"]'), null);
});

test("both frames expose per-slot remove actions and the swap action", () => {
  const { container } = renderStrip(bothFrames);
  const strip = region(container);
  assert.equal(strip.getAttribute("data-video-frame-count"), "2");
  assert.equal(strip.querySelectorAll('[data-frame-role][data-filled="true"]').length, 2);
  const removeFirst = strip.querySelector(
    '[data-frame-role="first"] [data-video-frame-remove="first"]',
  ) as HTMLButtonElement;
  assert.equal(
    removeFirst.getAttribute("aria-label"),
    nodeFlowEn.video.removeFrame.replace("{{frame}}", nodeFlowEn.video.firstFrame),
  );
  fireEvent.click(removeFirst);
  const removeEnd = strip.querySelector(
    '[data-frame-role="end"] [data-video-frame-remove="end"]',
  ) as HTMLButtonElement;
  fireEvent.click(removeEnd);
  assert.deepEqual(calls, ["remove:edge-1", "remove:edge-2"]);
  const swap = strip.querySelector('[data-video-frame-action="swap"]') as HTMLButtonElement;
  assert.equal(swap.getAttribute("aria-label"), nodeFlowEn.video.swapFrames);
  fireEvent.click(swap);
  assert.deepEqual(calls, ["remove:edge-1", "remove:edge-2", "swap"]);
});

test("disabled strips disable add, remove and swap without hiding the slots", () => {
  const { container } = renderStrip(bothFrames, true);
  const strip = region(container);
  assert.equal(strip.querySelectorAll('[data-frame-role][data-filled="true"]').length, 2);
  assert.equal(
    (strip.querySelector('[data-video-frame-action="swap"]') as HTMLButtonElement).disabled,
    true,
  );
  assert.equal(
    (strip.querySelector('[data-video-frame-remove="first"]') as HTMLButtonElement).disabled,
    true,
  );
  cleanup();
  const empty = renderStrip(emptyFirstFrame, true);
  assert.equal(
    (region(empty.container).querySelector('[data-video-frame-add="first"]') as HTMLButtonElement)
      .disabled,
    true,
  );
});
