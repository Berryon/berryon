import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import type { NodeFlowNode } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { NodeFlowVideoTrimDialog } = await import("./video-trim-dialog");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const CDN = "https://media.berryon.ai";
const openChanges: boolean[] = [];
const createCalls: Array<{
  nodeId: string;
  segments: Array<{ trimStart: number; trimEnd: number }>;
  mode: string;
}> = [];
let createImpl: () => Promise<void> = async () => {};

function createVideoNode(): NodeFlowNode {
  const node = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "node-1",
      title: "Clip",
      prompt: "A clip",
      video: {
        model: "veo-3.1-fast-generate-preview",
        mode: "text",
        duration: 8,
        aspectRatio: "16:9",
      },
    },
  );
  node.media = { id: "media-1", url: `${CDN}/clip.mp4` };
  return node;
}

function renderDialog(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowVideoTrimDialog, {
        node: createVideoNode(),
        open: true,
        onOpenChange: (open: boolean) => openChanges.push(open),
        onCreateSegments: (
          node: NodeFlowNode,
          segments: Array<{ trimStart: number; trimEnd: number }>,
          mode: string,
        ) => {
          createCalls.push({ nodeId: node.id, segments, mode });
          return createImpl();
        },
        ...overrides,
      } as never),
    ),
  );
}

function confirmTrim() {
  return screen.getByRole("button", { name: nodeFlowEn.videoTrim.confirmTrim });
}

function openSmartTab() {
  fireEvent.click(window.document.querySelector('[data-video-trim-mode="smart"]') as Element);
}

beforeEach(() => {
  openChanges.length = 0;
  createCalls.length = 0;
  createImpl = async () => {};
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("opening moves focus inside, Tab loops both ways, and Escape returns focus to the opener", async () => {
  render(React.createElement("button", { type: "button" }, "Trim video"));
  const opener = screen.getByRole("button", { name: "Trim video" });
  opener.focus();
  const dialog = renderDialog({
    onOpenChange: (open: boolean) => {
      openChanges.push(open);
      if (!open) dialog.unmount();
    },
  });
  assert.ok(screen.getByRole("dialog", { name: nodeFlowEn.videoTrim.title }));
  const close = screen.getByRole("button", { name: nodeFlowEn.videoTrim.close });
  const cancel = screen.getByRole("button", { name: nodeFlowEn.videoTrim.cancel });
  assert.ok(document.activeElement === close);
  fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
  assert.ok(document.activeElement === cancel);
  fireEvent.keyDown(cancel, { key: "Tab" });
  assert.ok(document.activeElement === close);
  opener.focus();
  assert.ok(document.activeElement === close);
  const video = screen.getByLabelText("Clip");
  video.focus();
  fireEvent.keyDown(video, { key: "Escape" });
  assert.deepEqual(openChanges, [false]);
  assert.equal(screen.queryByRole("dialog"), null);
  await waitFor(() => assert.ok(document.activeElement === opener));
});

test("trim mode creates one segment from the current in/out points", async () => {
  renderDialog();
  assert.ok(screen.getByRole("dialog"));
  assert.ok(screen.getByText(nodeFlowEn.videoTrim.duration.replace("{{seconds}}", "8.0")));
  await act(async () => {
    fireEvent.click(confirmTrim());
  });
  assert.deepEqual(createCalls, [
    { nodeId: "node-1", segments: [{ trimStart: 0, trimEnd: 8 }], mode: "trim" },
  ]);
  assert.deepEqual(openChanges, [false]);
});

test("after export replaces the source toolbar, focus moves to the selected result node", async () => {
  const toolbar = render(React.createElement("button", { type: "button" }, "Trim video"));
  screen.getByRole("button", { name: "Trim video" }).focus();
  const dialog = renderDialog({
    onCreateSegments: async () => {
      toolbar.rerender(
        React.createElement(
          "div",
          { className: "node-flow-canvas" },
          React.createElement("div", {
            className: "react-flow__node selected",
            role: "group",
            "aria-label": "Exported clip",
            tabIndex: 0,
          }),
        ),
      );
    },
    onOpenChange: () => dialog.unmount(),
  });
  await act(async () => {
    fireEvent.click(confirmTrim());
  });
  const resultNode = screen.getByRole("group", { name: "Exported clip" });
  await waitFor(() => assert.ok(document.activeElement === resultNode));
});

test("trim inputs and ranges update the exported segment", async () => {
  renderDialog();
  const start = window.document.querySelector("[data-video-trim-start]") as HTMLInputElement;
  const end = window.document.querySelector("[data-video-trim-end]") as HTMLInputElement;
  fireEvent.change(start, { target: { value: "1.5" } });
  fireEvent.change(end, { target: { value: "5.5" } });
  const rangeStart = window.document.querySelector(
    "[data-video-trim-range-start]",
  ) as HTMLInputElement;
  assert.equal(rangeStart.max, "8");
  assert.equal(rangeStart.step, "0.1");
  fireEvent.change(rangeStart, { target: { value: "2" } });
  await act(async () => {
    fireEvent.click(confirmTrim());
  });
  assert.deepEqual(createCalls[0]?.segments, [{ trimStart: 2, trimEnd: 5.5 }]);
});

test("invalid trim windows disable the confirm action", () => {
  renderDialog();
  const end = window.document.querySelector("[data-video-trim-end]") as HTMLInputElement;
  fireEvent.change(end, { target: { value: "0.4" } });
  assert.ok(window.document.querySelector("[data-video-trim-invalid]"));
  assert.equal(confirmTrim().hasAttribute("disabled"), true);
});

test("smart mode turns injected cuts into segments and creates all of them", async () => {
  const cuts: string[] = [];
  const detectCuts = async (url: string) => {
    cuts.push(url);
    return { duration: 10, cutTimes: [3, 7] };
  };
  renderDialog({ detectCuts });
  openSmartTab();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.videoTrim.smartCut }));
  });
  assert.deepEqual(cuts, [`${CDN}/clip.mp4`]);
  const segments = window.document.querySelectorAll("[data-video-segment]");
  assert.equal(segments.length, 3);
  assert.match(segments[0]?.textContent ?? "", /0\.00s – 3\.00s/);
  const confirmSmart = screen.getByRole("button", {
    name: nodeFlowEn.videoTrim.smartConfirm.replace("{{count}}", "3"),
  });
  await act(async () => {
    fireEvent.click(confirmSmart);
  });
  assert.equal(createCalls.length, 1);
  assert.equal(createCalls[0]?.mode, "smart");
  assert.deepEqual(createCalls[0]?.segments, [
    { trimStart: 0, trimEnd: 3 },
    { trimStart: 3, trimEnd: 7 },
    { trimStart: 7, trimEnd: 10 },
  ]);
});

test("zero cuts show the empty message and disable the smart confirm", async () => {
  renderDialog({ detectCuts: async () => ({ duration: 10, cutTimes: [] }) });
  openSmartTab();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.videoTrim.smartCut }));
  });
  assert.equal(
    window.document.querySelector("[data-video-no-cuts]")?.textContent,
    nodeFlowEn.videoTrim.noCuts,
  );
  assert.equal(
    (window.document.querySelector("[data-video-smart-confirm]") as HTMLButtonElement).disabled,
    true,
  );
});

test("analyzing blocks the smart action and shows progress", async () => {
  let release!: () => void;
  const pending = new Promise<{ duration: number; cutTimes: number[] }>((resolve) => {
    release = () => resolve({ duration: 10, cutTimes: [4] });
  });
  renderDialog({ detectCuts: () => pending });
  openSmartTab();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.videoTrim.smartCut }));
  const analyzing = window.document.querySelector("[data-video-smart-analyzing]") as HTMLElement;
  assert.ok(analyzing);
  assert.equal(
    (window.document.querySelector("[data-video-smart-cut]") as HTMLButtonElement).disabled,
    true,
  );
  await act(async () => {
    release();
  });
  assert.equal(window.document.querySelector("[data-video-smart-analyzing]"), null);
  assert.equal(window.document.querySelectorAll("[data-video-segment]").length, 2);
});

test("analysis failures surface an alert", async () => {
  renderDialog({
    detectCuts: async () => {
      throw new Error("decode failed");
    },
  });
  openSmartTab();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.videoTrim.smartCut }));
  });
  const alert = window.document.querySelector("[data-video-trim-error]") as HTMLElement;
  assert.ok(alert);
  assert.equal(alert.getAttribute("role"), "alert");
  assert.match(alert.textContent ?? "", /Smart cut analysis failed/);
});

test("locked dialogs disable the trim controls and smart action", () => {
  renderDialog({ locked: true });
  assert.equal(
    (window.document.querySelector("[data-video-trim-start]") as HTMLInputElement).disabled,
    true,
  );
  assert.equal(
    (window.document.querySelector("[data-video-trim-range-end]") as HTMLInputElement).disabled,
    true,
  );
  assert.equal(confirmTrim().hasAttribute("disabled"), true);
  openSmartTab();
  assert.equal(
    (window.document.querySelector("[data-video-smart-cut]") as HTMLButtonElement).disabled,
    true,
  );
});

test("pending creation disables the dialog and shows the creating state", async () => {
  let release!: () => void;
  createImpl = () =>
    new Promise<void>((resolve) => {
      release = () => resolve();
    });
  renderDialog();
  await act(async () => {
    fireEvent.click(confirmTrim());
  });
  assert.ok(window.document.querySelector("[data-video-trim-creating]"));
  assert.equal(
    (window.document.querySelector("[data-video-trim-confirm]") as HTMLButtonElement).disabled,
    true,
  );
  assert.ok(document.activeElement === screen.getByRole("dialog"));
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  fireEvent.pointerDown(document.body);
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.videoTrim.close }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.videoTrim.cancel }));
  assert.deepEqual(openChanges, []);
  await act(async () => {
    release();
  });
  assert.deepEqual(openChanges, [false]);
});

test("the close action returns control to the host", () => {
  renderDialog();
  fireEvent.click(window.document.querySelector("[data-video-trim-close]") as Element);
  assert.deepEqual(openChanges, [false]);
});
