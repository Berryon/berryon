import assert from "node:assert/strict";
import test, { after } from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { nodeFlow: nodeFlowZh } = await import("@/locales/zh-CN/node-flow");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { buildNodeFlowTimeline } = await import("@/lib/node-flow-timeline");
const { NodeFlowTimeline } = await import("./timeline");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

after(() => {
  cleanup();
  dom.restore();
});

const VIDEO = {
  model: "veo-3.1-fast-generate-preview",
  mode: "text",
  duration: 5,
  aspectRatio: "16:9",
} as const;

function fixture(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      {
        id: "v1",
        title: "Opening",
        media: { id: "m-Opening", url: "https://cdn.test/video.mp4" },
        video: VIDEO,
      },
    ),
    createNodeFlowNode(
      "video",
      { x: 0, y: 100 },
      {
        id: "v2",
        title: "Closing",
        media: { id: "m-Closing", url: "https://cdn.test/video.mp4" },
        video: VIDEO,
      },
    ),
    createNodeFlowNode(
      "audio",
      { x: 400, y: 0 },
      { id: "a1", title: "Narration 1", media: { id: "m-a1", url: "https://cdn.test/a1.mp3" } },
    ),
    createNodeFlowNode("audio", { x: 400, y: 100 }, { id: "a-empty", title: "Not generated" }),
  );
  return document;
}

function mount(initial: NodeFlowDocument, props: Record<string, unknown> = {}) {
  const state = { current: initial };
  function Host() {
    const [document, setDocument] = React.useState(state.current);
    return React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowTimeline, {
        document,
        onChange: (next: NodeFlowDocument) => {
          state.current = next;
          setDocument(next);
        },
        ...props,
      } as never),
    );
  }
  const view = render(React.createElement(Host));
  return { state, view };
}

test("a later canvas video node is offered in the add-shot picker, not auto-added", async () => {
  const persisted = (await import("@/lib/node-flow-timeline")).updateNodeFlowTimelineShot(
    fixture(),
    "v1",
    { narration: "one" },
  );
  const withExtra: NodeFlowDocument = {
    ...persisted,
    nodes: [
      ...persisted.nodes,
      createNodeFlowNode(
        "video",
        { x: 0, y: 300 },
        {
          id: "final",
          title: "Final film",
          media: { id: "m-Finalfilm", url: "https://cdn.test/video.mp4" },
          video: VIDEO,
        },
      ),
    ],
  };
  const { state, view } = mount(withExtra);
  assert.equal(window.document.querySelectorAll("[data-film-clip]").length, 2);
  const picker = view.container.ownerDocument.querySelector(
    "[data-timeline-add-shot]",
  ) as HTMLSelectElement;
  assert.ok(picker);
  assert.ok([...picker.options].some((option) => option.value === "final"));
  await act(async () => {
    fireEvent.change(picker, { target: { value: "final" } });
  });
  assert.deepEqual(
    buildNodeFlowTimeline(state.current).shots.map((shot) => shot.nodeId),
    ["v1", "v2", "final"],
  );
  assert.equal(nodeFlowDocumentSchema.safeParse(state.current).success, true);
  cleanup();
});

test("the voiceover picker lists only audio nodes with media and binds the chosen node", async () => {
  const { state } = mount(fixture());
  fireEvent.click(window.document.querySelectorAll("[data-film-clip]")[1]!);
  const pickers = [
    ...window.document.querySelectorAll<HTMLSelectElement>("[data-timeline-voiceover-node]"),
  ];
  assert.equal(pickers.length, 1, "only selected clip");
  const labels = [...(pickers[0] as HTMLSelectElement).options].map((option) => option.textContent);
  assert.ok(labels.includes("Narration 1"));
  assert.ok(!labels.includes("Not generated"));
  await act(async () => {
    fireEvent.change(pickers[0] as HTMLSelectElement, { target: { value: "a1" } });
  });
  const shot = buildNodeFlowTimeline(state.current).shots[1];
  assert.equal(shot?.nodeId, "v2");
  assert.equal(shot?.voiceoverUrl, "https://cdn.test/a1.mp3");
  assert.equal(shot?.voiceoverNodeId, "a1");
  assert.match(
    window.document.querySelector("[data-timeline-voiceover]")?.textContent ?? "",
    /Narration 1/,
  );
  // Clearing returns to the upload/pick controls.
  await act(async () => {
    fireEvent.click(window.document.querySelector("[data-timeline-voiceover-clear]") as Element);
  });
  assert.equal(buildNodeFlowTimeline(state.current).shots[1]?.voiceoverUrl, null);
  cleanup();
});

test("the chosen export quality is passed to the exporter", async () => {
  const calls: Array<{ quality?: string } | undefined> = [];
  const handleRef = React.createRef<import("./timeline").NodeFlowTimelineHandle>();
  mount(fixture(), {
    handleRef,
    onExport: async (_plan: unknown, _progress: unknown, options?: { quality?: string }) => {
      calls.push(options);
      return {
        blob: new Blob(["x"]),
        mimeType: "video/mp4",
        durationSeconds: 10,
        width: 1280,
        height: 720,
      };
    },
  });
  const select = window.document.querySelector("[data-timeline-quality]") as HTMLSelectElement;
  assert.equal(select.value, "1080p");
  fireEvent.change(select, { target: { value: "720p" } });
  await act(async () => {
    assert.ok(handleRef.current);
    handleRef.current.exportFilm();
  });
  assert.deepEqual(calls, [{ quality: "720p" }]);
  cleanup();
});

test("a bound voiceover keeps its audio node title while that node's media is cleared", async () => {
  const { state, view } = mount(fixture());
  const picker = window.document.querySelectorAll<HTMLSelectElement>(
    "[data-timeline-voiceover-node]",
  )[0] as HTMLSelectElement;
  await act(async () => {
    fireEvent.change(picker, { target: { value: "a1" } });
  });
  // Regeneration clears the node's media; the binding must still read as that node.
  const cleared: NodeFlowDocument = {
    ...state.current,
    nodes: state.current.nodes.map((node) => {
      if (node.id !== "a1") return node;
      const { media: _media, ...rest } = node;
      return rest as typeof node;
    }),
  };
  view.rerender(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowTimeline, {
        document: cleared,
        onChange: () => undefined,
      } as never),
    ),
  );
  const label = window.document.querySelector("[data-timeline-voiceover]")?.textContent ?? "";
  assert.match(label, /Narration 1/);
  assert.doesNotMatch(label, /Untitled audio/);
  cleanup();
});

test("the new timeline keys exist in both locales", () => {
  const keys = [
    "pickVoiceoverNode",
    "voiceoverFromNode",
    "untitledAudio",
    "addShot",
    "untitledVideo",
    "removeShot",
    "quality",
    "quality1080p",
    "quality720p",
  ] as const;
  for (const key of keys) {
    assert.ok(nodeFlowEn.timeline[key], `en ${key}`);
    assert.ok(nodeFlowZh.timeline[key], `zh-CN ${key}`);
  }
});

test("an audio node can supply persisted film music without changing voiceovers", () => {
  const { state } = mount(fixture());
  fireEvent.click(window.document.querySelector("[data-film-music]")!);
  const picker = window.document.querySelector<HTMLSelectElement>("[data-timeline-music]")!;
  assert.deepEqual(
    [...picker.options].map((option) => option.value).filter((value) => value.startsWith("node:")),
    ["node:a1"],
  );
  fireEvent.change(picker, { target: { value: "node:a1" } });
  const plan = buildNodeFlowTimeline(nodeFlowDocumentSchema.parse(state.current));
  assert.equal(plan.audio.musicUrl, "https://cdn.test/a1.mp3");
  assert.equal(plan.audio.musicName, "Narration 1");
  assert.ok(plan.shots.every((shot) => !shot.voiceoverUrl));
  assert.equal(picker.selectedOptions[0]?.textContent, "Narration 1");
  fireEvent.change(picker, { target: { value: "rain-ambient" } });
  const switched = buildNodeFlowTimeline(state.current);
  assert.equal(switched.audio.musicUrl, null);
  assert.equal(switched.audio.musicTrack, "rain-ambient");
  cleanup();
});

test("film shortcuts leave text, composing input and key repeats alone", () => {
  const { state, view } = mount(fixture());
  const area = view.container.querySelector("textarea")!;
  const workspace = view.container.querySelector("[data-film-workspace]")!;
  fireEvent.keyDown(area, { key: "Delete" });
  fireEvent.keyDown(workspace, { key: "Delete", repeat: true });
  fireEvent.keyDown(workspace, { key: "Backspace", isComposing: true, keyCode: 229 });
  assert.equal(buildNodeFlowTimeline(state.current).shots.length, 2);
  fireEvent.keyDown(workspace, { key: "Delete" });
  assert.deepEqual(
    buildNodeFlowTimeline(state.current).shots.map((shot) => shot.nodeId),
    ["v2"],
  );
  fireEvent.keyDown(workspace, { key: "Delete" });
  assert.equal(buildNodeFlowTimeline(state.current).shots.length, 1);
  cleanup();
});

test("cancellation ignores late export progress and completion", async () => {
  const handleRef = React.createRef<import("./timeline").NodeFlowTimelineHandle>();
  type Result = import("@/lib/node-flow-film-export").NodeFlowFilmExportResult;
  let finish!: (file: Result) => void;
  const result = new Promise<Result>((resolve) => {
    finish = resolve;
  });
  const { view } = mount(fixture(), {
    handleRef,
    onExport: async (_plan: unknown, report: (progress: unknown) => void) => {
      const file = await result;
      report({ phase: "done", completedSeconds: 10, totalSeconds: 10, shotIndex: 2, shotCount: 2 });
      return file;
    },
  });
  await act(async () => handleRef.current?.exportFilm());
  fireEvent.click(view.container.querySelector("[data-editor-handoff-cancel]")!);
  await act(async () =>
    finish({
      blob: new Blob(["x"]),
      mimeType: "video/mp4",
      durationSeconds: 10,
      width: 1280,
      height: 720,
    }),
  );
  assert.equal(view.container.querySelector("[data-editor-handoff-download]"), null);
  assert.equal(view.container.querySelector("[data-editor-handoff-cancel]"), null);
  cleanup();
});
