import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowVideoDraft,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode, createNodeFlowRun } = await import("@/lib/node-flow");
const { buildNodeFlowTimeline } = await import("@/lib/node-flow-timeline");
const { NodeFlowStoryboard } = await import("./storyboard");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";
const BASE_VIDEO: NodeFlowVideoDraft = {
  model: "veo-3.1-fast-generate-preview",
  mode: "text",
  duration: 4,
  aspectRatio: "16:9",
};

const selected: string[] = [];
const copied: string[] = [];
const changed: NodeFlowDocument[] = [];

function videoNode(
  id: string,
  position: { x: number; y: number },
  options: {
    title?: string;
    prompt?: string;
    video?: NodeFlowVideoDraft;
    media?: NodeFlowNode["media"];
  } = {},
): NodeFlowNode {
  const node = createNodeFlowNode("video", position, {
    id,
    title: options.title ?? id,
    prompt: options.prompt ?? `Prompt ${id}`,
    video: options.video ?? BASE_VIDEO,
  });
  if (options.media) node.media = options.media;
  return node;
}

function documentWith(nodes: NodeFlowNode[]): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  return document;
}

function threeShotDocument(): NodeFlowDocument {
  return documentWith([
    videoNode(
      "shot-b",
      { x: 400, y: 100 },
      {
        title: "Second shot",
        prompt: "Second prompt",
        video: { ...BASE_VIDEO, duration: 6, audio: true },
      },
    ),
    videoNode(
      "shot-a",
      { x: 0, y: 0 },
      {
        title: "Opening shot",
        prompt: "First prompt",
        media: { id: "media-1", url: "https://cdn.example.com/opening.mp4" },
      },
    ),
    videoNode(
      "shot-c",
      { x: 800, y: 100 },
      {
        title: "Closing shot",
        prompt: "Third prompt",
        video: { ...BASE_VIDEO, duration: 5, mode: "first-frame" },
      },
    ),
  ]);
}

function storyboardElement(document: NodeFlowDocument, overrides: Record<string, unknown> = {}) {
  return React.createElement(
    I18nextProvider,
    { i18n },
    React.createElement(NodeFlowStoryboard, {
      document,
      onSelect: (nodeId: string) => selected.push(nodeId),
      onCopy: (markdown: string) => copied.push(markdown),
      ...overrides,
    } as never),
  );
}

function renderStoryboard(document: NodeFlowDocument, overrides: Record<string, unknown> = {}) {
  return render(storyboardElement(document, overrides));
}

function openPanel() {
  fireEvent.click(window.document.querySelector("[data-storyboard-trigger]") as Element);
}

function chooseFile(input: HTMLInputElement, file: File) {
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  fireEvent.change(input);
}

function stubObjectUrls() {
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  const originalClick = window.HTMLAnchorElement.prototype.click;
  const created: Blob[] = [];
  const urls: string[] = [];
  const revoked: string[] = [];
  const anchors: HTMLAnchorElement[] = [];
  URL.createObjectURL = (blob: Blob) => {
    const url = `blob:storyboard-${urls.length + 1}`;
    urls.push(url);
    created.push(blob);
    return url;
  };
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };
  window.HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    anchors.push(this);
  };
  return {
    created,
    urls,
    revoked,
    anchors,
    restore: () => {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      window.HTMLAnchorElement.prototype.click = originalClick;
    },
  };
}

beforeEach(() => {
  selected.length = 0;
  copied.length = 0;
  changed.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("the trigger toggles the panel and an empty canvas shows the empty state", () => {
  const { container } = renderStoryboard(createNodeFlowDocument());
  assert.equal(container.querySelector("[data-storyboard-panel]"), null);
  openPanel();
  const panel = container.querySelector("[data-storyboard-panel]");
  assert.ok(panel);
  assert.equal(
    screen.getByText(nodeFlowEn.storyboard.empty).textContent,
    nodeFlowEn.storyboard.empty,
  );
  assert.equal(container.querySelectorAll("[data-storyboard-shot-index]").length, 0);
  fireEvent.click(container.querySelector("[data-storyboard-close]") as Element);
  assert.equal(container.querySelector("[data-storyboard-panel]"), null);
  openPanel();
  assert.ok(container.querySelector("[data-storyboard-panel]"));
});

test("shots render in timeline order with number, title, duration and parameters", () => {
  const { container } = renderStoryboard(threeShotDocument());
  openPanel();
  const rows = [...container.querySelectorAll("[data-storyboard-shot-index]")];
  assert.deepEqual(
    rows.map((row) => row.getAttribute("data-storyboard-shot-index")),
    ["1", "2", "3"],
  );
  assert.match(rows[0]?.textContent ?? "", /Opening shot/);
  assert.match(rows[1]?.textContent ?? "", /Second shot/);
  assert.match(rows[2]?.textContent ?? "", /Closing shot/);
  assert.match(rows[0]?.textContent ?? "", /4\.0s/);
  assert.match(rows[1]?.textContent ?? "", /6\.0s/);
  assert.match(rows[2]?.textContent ?? "", /5\.0s/);
  // Parameter summary carries the localized model name, mode, audio and aspect ratio.
  assert.match(rows[0]?.textContent ?? "", /Veo Fast/);
  assert.match(rows[0]?.textContent ?? "", /Text to video/);
  assert.match(rows[0]?.textContent ?? "", /16:9/);
  assert.match(rows[1]?.textContent ?? "", new RegExp(nodeFlowEn.storyboard.audioOn));
  assert.match(rows[2]?.textContent ?? "", /First frame/);
  assert.equal(screen.getByText("3 shots · 15.0s").textContent, "3 shots · 15.0s");
  // The first shot has persisted media, so it renders a video thumbnail.
  assert.equal(rows[0]?.querySelectorAll("video").length, 1);
});

test("run lifecycle status and error copy reach the status pill", () => {
  const document = documentWith([videoNode("failed-shot", { x: 0, y: 0 })]);
  const run = createNodeFlowRun(document, "failed-shot", PROJECT_ID);
  document.runs.push({ ...run, status: "failed", error: "Provider rejected the prompt" });
  const { container } = renderStoryboard(document);
  openPanel();
  const pill = container.querySelector('[data-storyboard-shot-index="1"] .nf-storyboard-status');
  assert.ok(pill);
  assert.equal(pill.getAttribute("data-status"), "failed");
  assert.equal(pill.textContent, nodeFlowEn.status.failed);
  assert.equal(pill.getAttribute("title"), "Provider rejected the prompt");
});

test("copy writes a localized markdown table with one row per shot", () => {
  const { container } = renderStoryboard(threeShotDocument());
  openPanel();
  fireEvent.click(container.querySelector("[data-storyboard-copy]") as Element);
  assert.equal(copied.length, 1);
  const markdown = copied[0] ?? "";
  assert.ok(markdown.startsWith(`# ${nodeFlowEn.storyboard.title}`));
  assert.ok(markdown.includes(nodeFlowEn.storyboard.markdownHeader));
  const rows = markdown.split("\n").filter((line) => /^\| \d+ \|/.test(line));
  assert.equal(rows.length, 3);
  assert.match(rows[0] ?? "", /\| 1 \| Opening shot \|/);
  assert.match(rows[0] ?? "", /4\.0s/);
  assert.match(rows[0] ?? "", /4\.0s \| .* \| First prompt \|/);
  assert.match(rows[1] ?? "", /6\.0s/);
  assert.match(rows[2] ?? "", /5\.0s/);
});

test("markdown cells escape pipes and fold newlines so the table stays aligned", () => {
  const document = documentWith([
    videoNode(
      "shot",
      { x: 0, y: 0 },
      { title: String.raw`A | B \| C`, prompt: "line one\nline two" },
    ),
  ]);
  renderStoryboard(document);
  openPanel();
  fireEvent.click(window.document.querySelector("[data-storyboard-copy]") as Element);
  const row = (copied[0] ?? "").split("\n").find((line) => /^\| 1 \|/.test(line)) ?? "";
  // Backslashes are escaped before pipes, so the literal "A | B \| C" stays one table cell.
  assert.ok(row.includes(String.raw`A \| B \\\| C`), row);
  assert.match(row, /line one line two/);
});

test("clicking a shot locates its node and keeps the panel open", () => {
  const { container } = renderStoryboard(threeShotDocument());
  openPanel();
  fireEvent.click(container.querySelector('[data-storyboard-shot-index="2"]') as Element);
  assert.deepEqual(selected, ["shot-b"]);
  assert.ok(container.querySelector("[data-storyboard-panel]"));
});

test("without onChange the storyboard is read-only but still exportable", () => {
  const { container } = renderStoryboard(threeShotDocument());
  openPanel();
  const select = container.querySelector("[data-storyboard-shot-size]") as HTMLSelectElement;
  assert.equal(select.disabled, true);
  assert.equal(
    (container.querySelector("[data-storyboard-dialogue]") as HTMLInputElement).disabled,
    true,
  );
  assert.equal(
    (container.querySelector("[data-storyboard-narration]") as HTMLInputElement).disabled,
    true,
  );
  assert.equal(
    (container.querySelector("[data-storyboard-csv-import]") as HTMLButtonElement).disabled,
    true,
  );
  assert.equal(
    (container.querySelector("[data-storyboard-template-import]") as HTMLButtonElement).disabled,
    true,
  );
  assert.ok(container.querySelector("[data-storyboard-readonly]"));
  assert.equal(
    (container.querySelector("[data-storyboard-csv-export]") as HTMLButtonElement).disabled,
    false,
  );
});

test("editing shot size, dialogue and narration writes back through onChange", () => {
  const document = threeShotDocument();
  const view = renderStoryboard(document, {
    onChange: (next: NodeFlowDocument) => changed.push(next),
  });
  openPanel();
  const select = view.container.querySelector("[data-storyboard-shot-size]") as HTMLSelectElement;
  assert.equal(select.disabled, false);
  assert.equal(select.value, "");
  fireEvent.change(select, { target: { value: "close-up" } });
  assert.equal(changed.length, 1);
  const sized = changed[0]!;
  assert.equal(sized.timeline?.shots[0]?.shotSize, "close-up");
  assert.equal(nodeFlowDocumentSchema.safeParse(sized).success, true);
  // The panel follows the committed document before the next edit.
  view.rerender(
    storyboardElement(sized, { onChange: (next: NodeFlowDocument) => changed.push(next) }),
  );
  const dialogue = view.container.querySelector("[data-storyboard-dialogue]") as HTMLInputElement;
  fireEvent.change(dialogue, { target: { value: "A quiet line" } });
  const dialogueDoc = changed.at(-1)!;
  assert.equal(dialogueDoc.timeline?.shots[0]?.dialogue, "A quiet line");
  assert.equal(dialogueDoc.timeline?.shots[0]?.shotSize, "close-up");
  view.rerender(
    storyboardElement(dialogueDoc, {
      onChange: (next: NodeFlowDocument) => changed.push(next),
    }),
  );
  const narration = view.container.querySelector("[data-storyboard-narration]") as HTMLInputElement;
  fireEvent.change(narration, { target: { value: "Opening voice" } });
  const narrationDoc = changed.at(-1)!;
  assert.equal(narrationDoc.timeline?.shots[0]?.narration, "Opening voice");
  assert.equal(narrationDoc.timeline?.shots[0]?.dialogue, "A quiet line");
  // Editing controls never trigger node selection or touch other metadata.
  assert.deepEqual(selected, []);
  assert.equal(narrationDoc.timeline?.transition, "cut");
  assert.equal(nodeFlowDocumentSchema.safeParse(narrationDoc).success, true);
});

test("CSV export downloads the timeline-ordered storyboard", async () => {
  const stub = stubObjectUrls();
  try {
    const view = renderStoryboard(threeShotDocument());
    openPanel();
    fireEvent.click(view.container.querySelector("[data-storyboard-csv-export]") as Element);
    assert.equal(stub.created.length, 1);
    assert.match(stub.created[0]?.type ?? "", /text\/csv/);
    const csv = await stub.created[0]?.text();
    assert.ok(csv?.includes("shot,shot_size,duration_seconds,narration,dialogue,status"));
    assert.equal(csv?.trimEnd().split("\n").length, 4);
    assert.match(csv ?? "", /^1,,4\.0,,,idle$/m);
    assert.equal(stub.anchors[0]?.getAttribute("download"), "berryon-storyboard-15.0s.csv");
    assert.equal(stub.anchors[0]?.getAttribute("href"), "blob:storyboard-1");
    // The generated URL is revoked on unmount, not while it backs the download.
    assert.deepEqual(stub.revoked, []);
    view.unmount();
    assert.deepEqual(stub.revoked, ["blob:storyboard-1"]);
  } finally {
    stub.restore();
  }
});

test("CSV import applies rows in timeline order and shows a notice", async () => {
  const view = renderStoryboard(threeShotDocument(), {
    onChange: (next: NodeFlowDocument) => changed.push(next),
  });
  openPanel();
  const input = view.container.querySelector(
    "[data-storyboard-csv-import-input]",
  ) as HTMLInputElement;
  assert.equal(input.type, "file");
  assert.equal(input.accept, ".csv,text/csv");
  const csv = [
    "shot,shot_size,duration_seconds,narration,dialogue,status",
    "1,wide,4.0,Voice one,Line one,succeeded",
    "2,medium,6.0,,Line two,succeeded",
    "3,close-up,5.0,Voice three,,succeeded",
  ].join("\n");
  await act(async () => {
    chooseFile(input, new File([csv], "board.csv", { type: "text/csv" }));
  });
  assert.equal(changed.length, 1);
  const next = changed[0]!;
  const plan = buildNodeFlowTimeline(next);
  assert.equal(plan.shots[0]?.shotSize, "wide");
  assert.equal(plan.shots[0]?.narration, "Voice one");
  assert.equal(plan.shots[0]?.dialogue, "Line one");
  assert.equal(plan.shots[2]?.shotSize, "close-up");
  assert.equal(nodeFlowDocumentSchema.safeParse(next).success, true);
  assert.equal(
    view.container.querySelector("[data-storyboard-notice]")?.textContent,
    nodeFlowEn.storyboardEdit.appliedCsv,
  );
  assert.deepEqual(selected, []);
});

test("invalid CSV shows an inline error and never writes the document", async () => {
  const view = renderStoryboard(threeShotDocument(), {
    onChange: (next: NodeFlowDocument) => changed.push(next),
  });
  openPanel();
  const input = view.container.querySelector(
    "[data-storyboard-csv-import-input]",
  ) as HTMLInputElement;
  await act(async () => {
    chooseFile(input, new File(["not,a,storyboard"], "bad.csv", { type: "text/csv" }));
  });
  const alert = view.container.querySelector("[data-storyboard-error]") as HTMLElement;
  assert.ok(alert);
  assert.equal(alert.getAttribute("role"), "alert");
  assert.match(alert.textContent ?? "", new RegExp(nodeFlowEn.storyboardEdit.importFailed));
  assert.equal(changed.length, 0);
});

test("film-template export writes the versioned JSON payload", async () => {
  const stub = stubObjectUrls();
  try {
    const view = renderStoryboard(threeShotDocument());
    openPanel();
    fireEvent.click(view.container.querySelector("[data-storyboard-template-export]") as Element);
    assert.equal(stub.created.length, 1);
    assert.match(stub.created[0]?.type ?? "", /application\/json/);
    const parsed = JSON.parse((await stub.created[0]?.text()) ?? "null") as {
      format?: string;
      version?: number;
      shots?: unknown[];
    };
    assert.equal(parsed.format, "berryon-film-template");
    assert.equal(parsed.version, 1);
    assert.equal(parsed.shots?.length, 3);
    assert.equal(stub.anchors[0]?.getAttribute("download"), "berryon-film-template.json");
  } finally {
    stub.restore();
  }
});

test("film-template import applies transition/audio/metadata; length mismatch errors", async () => {
  const document = threeShotDocument();
  const view = renderStoryboard(document, {
    onChange: (next: NodeFlowDocument) => changed.push(next),
  });
  openPanel();
  const input = view.container.querySelector(
    "[data-storyboard-template-import-input]",
  ) as HTMLInputElement;
  assert.equal(input.type, "file");
  assert.equal(input.accept, ".json,application/json");
  const template = {
    format: "berryon-film-template",
    version: 1,
    transition: "fade",
    audio: { musicTrack: "soft-pulse", musicVolume: 0.5, shotAudioVolume: 0.8, duckMusic: false },
    shots: [
      { shotSize: "wide", narration: "N1", dialogue: "D1" },
      { shotSize: "medium", narration: "N2", dialogue: "D2" },
      { shotSize: "close-up", narration: "N3", dialogue: "D3" },
    ],
  };
  await act(async () => {
    chooseFile(
      input,
      new File([JSON.stringify(template)], "film.json", { type: "application/json" }),
    );
  });
  assert.equal(changed.length, 1);
  const next = changed[0]!;
  const plan = buildNodeFlowTimeline(next);
  assert.equal(plan.transition, "fade");
  assert.equal(plan.audio.musicTrack, "soft-pulse");
  assert.equal(plan.audio.musicVolume, 0.5);
  assert.equal(plan.shots[1]?.shotSize, "medium");
  assert.equal(plan.shots[2]?.dialogue, "D3");
  assert.equal(nodeFlowDocumentSchema.safeParse(next).success, true);
  assert.equal(
    view.container.querySelector("[data-storyboard-notice]")?.textContent,
    nodeFlowEn.storyboardEdit.appliedTemplate,
  );
  // A shot-count mismatch is rejected without a document write.
  const mismatch = { ...template, shots: template.shots.slice(0, 2) };
  await act(async () => {
    chooseFile(
      input,
      new File([JSON.stringify(mismatch)], "short.json", { type: "application/json" }),
    );
  });
  assert.equal(changed.length, 1);
  assert.ok(view.container.querySelector("[data-storyboard-error]"));
});

test("keyboard events inside the edit controls never locate the node", () => {
  const document = threeShotDocument();
  const view = renderStoryboard(document, {
    onChange: (next: NodeFlowDocument) => changed.push(next),
  });
  openPanel();
  const row = view.container.querySelector('[data-storyboard-shot-index="1"]') as HTMLElement;
  const dialogue = row.querySelector("[data-storyboard-dialogue]") as HTMLInputElement;
  fireEvent.keyDown(dialogue, { key: " ", code: "Space" });
  fireEvent.keyDown(dialogue, { key: "Enter", code: "Enter" });
  const narration = row.querySelector("[data-storyboard-narration]") as HTMLInputElement;
  fireEvent.keyDown(narration, { key: " ", code: "Space" });
  fireEvent.keyDown(narration, { key: "Enter", code: "Enter" });
  assert.deepEqual(selected, []);
  // The row itself is still keyboard-activatable.
  fireEvent.keyDown(row, { key: "Enter", code: "Enter" });
  assert.deepEqual(selected, ["shot-a"]);
});

test("re-importing a valid template that changes nothing shows applied rather than an error", async () => {
  const document = threeShotDocument();
  const onChange = (next: NodeFlowDocument) => changed.push(next);
  const view = renderStoryboard(document, { onChange });
  openPanel();
  const input = view.container.querySelector(
    "[data-storyboard-template-import-input]",
  ) as HTMLInputElement;
  const template = {
    format: "berryon-film-template",
    version: 1,
    transition: "fade",
    audio: { musicTrack: "soft-pulse", musicVolume: 0.5, shotAudioVolume: 0.8, duckMusic: false },
    shots: [
      { shotSize: "wide", narration: "N1", dialogue: "D1" },
      { shotSize: "medium", narration: "N2", dialogue: "D2" },
      { shotSize: "close-up", narration: "N3", dialogue: "D3" },
    ],
  };
  const file = new File([JSON.stringify(template)], "film.json", { type: "application/json" });
  await act(async () => {
    chooseFile(input, file);
  });
  assert.equal(changed.length, 1);
  // Simulate the controlled owner committing and re-rendering with the new document.
  view.rerender(storyboardElement(changed.at(-1)!, { onChange }));
  await act(async () => {
    chooseFile(
      input,
      new File([JSON.stringify(template)], "film.json", { type: "application/json" }),
    );
  });
  assert.equal(changed.length, 1);
  assert.equal(view.container.querySelector("[data-storyboard-error]"), null);
  assert.equal(
    view.container.querySelector("[data-storyboard-notice]")?.textContent,
    nodeFlowEn.storyboardEdit.appliedTemplate,
  );
});
