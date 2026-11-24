import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument, type NodeFlowNode } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { NodeFlowAudioPanel } = await import("./audio-panel");
const { NodeFlowBatchQueue } = await import("./batch-queue");
const { NodeFlowConsistency } = await import("./consistency");
const { NodeFlowStoryboard } = await import("./storyboard");
const { NodeFlowTimeline } = await import("./timeline");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

function shotDocument(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  const node: NodeFlowNode = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "shot-a",
      title: "Opening",
      prompt: "Opening",
      video: {
        model: "veo-3.1-fast-generate-preview",
        mode: "text",
        duration: 4,
        aspectRatio: "16:9",
      },
    },
  );
  document.nodes.push(node);
  return document;
}

function fakeEditor() {
  let current = createNodeFlowDocument();
  return {
    commit: (update: (document: NodeFlowDocument) => NodeFlowDocument) => {
      const next = update(current);
      if (next === current) return false;
      current = next;
      return true;
    },
  };
}

/**
 * The canvas keeps one slot per screen edge: audio/timeline bottom-left, storyboard/batch/
 * consistency right. This mirrors that wiring so the exclusivity itself stays covered.
 */
function PanelSlots() {
  const [bottomPanel, setBottomPanel] = React.useState<"audio" | "timeline" | null>(null);
  const [rightPanel, setRightPanel] = React.useState<"storyboard" | "batch" | "consistency" | null>(
    null,
  );
  const editor = React.useMemo(fakeEditor, []);
  return React.createElement(
    "div",
    null,
    React.createElement(NodeFlowAudioPanel, {
      document: createNodeFlowDocument(),
      editor,
      locked: false,
      loadAudioAssets: async () => [],
      open: bottomPanel === "audio",
      onOpenChange: (open: boolean) => setBottomPanel(open ? "audio" : null),
    } as never),
    React.createElement(NodeFlowTimeline, {
      document: shotDocument(),
      onChange: () => true,
      open: bottomPanel === "timeline",
      onOpenChange: (open: boolean) => setBottomPanel(open ? "timeline" : null),
    } as never),
    React.createElement(NodeFlowStoryboard, {
      document: shotDocument(),
      onSelect: () => {},
      open: rightPanel === "storyboard",
      onOpenChange: (open: boolean) => setRightPanel(open ? "storyboard" : null),
    } as never),
    React.createElement(NodeFlowBatchQueue, {
      document: shotDocument(),
      projectId: "project-a",
      runNode: async () => {},
      open: rightPanel === "batch",
      onOpenChange: (open: boolean) => setRightPanel(open ? "batch" : null),
    } as never),
    React.createElement(NodeFlowConsistency, {
      document: shotDocument(),
      editor,
      locked: false,
      loadSubjects: async () => [],
      open: rightPanel === "consistency",
      onOpenChange: (open: boolean) => setRightPanel(open ? "consistency" : null),
    } as never),
  );
}

function click(selector: string) {
  const element = window.document.querySelector(selector) as Element;
  assert.ok(element, selector);
  fireEvent.click(element);
}

const PANELS = {
  audio: "[data-audio-panel]",
  timeline: "[data-timeline-panel]",
  storyboard: "[data-storyboard-panel]",
  batch: "[data-batch-panel]",
  consistency: "[data-consistency-panel]",
} as const;

const TRIGGERS = {
  audio: "[data-audio-trigger]",
  timeline: "[data-timeline-trigger]",
  storyboard: "[data-storyboard-trigger]",
  batch: "[data-batch-trigger]",
  consistency: "[data-consistency-trigger]",
} as const;

function openPanels() {
  return Object.entries(PANELS)
    .filter(([, selector]) => window.document.querySelector(selector))
    .map(([name]) => name);
}

/** Opening a panel kicks off its async data load; flush it inside act so React stays quiet. */
async function open(name: keyof typeof TRIGGERS) {
  await act(async () => {
    click(TRIGGERS[name]);
  });
}

afterEach(() => cleanup());
after(() => dom.restore());

test("opening a bottom-left panel closes the other", async () => {
  render(React.createElement(I18nextProvider, { i18n }, React.createElement(PanelSlots)));

  await open("audio");
  assert.deepEqual(openPanels(), ["audio"]);

  await open("timeline");
  assert.deepEqual(openPanels(), ["timeline"]);

  await open("audio");
  assert.deepEqual(openPanels(), ["audio"]);

  await open("audio");
  assert.deepEqual(openPanels(), []);
});

test("opening a right-edge panel closes the others", async () => {
  render(React.createElement(I18nextProvider, { i18n }, React.createElement(PanelSlots)));

  await open("storyboard");
  assert.deepEqual(openPanels(), ["storyboard"]);

  await open("batch");
  assert.deepEqual(openPanels(), ["batch"]);

  await open("consistency");
  assert.deepEqual(openPanels(), ["consistency"]);

  await open("storyboard");
  assert.deepEqual(openPanels(), ["storyboard"]);

  await open("storyboard");
  assert.deepEqual(openPanels(), []);
});
