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
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { buildNodeFlowTimeline } = await import("@/lib/node-flow-timeline");
const { NodeFlowTimeline } = await import("./timeline");

import type { NodeFlowFilmExportResult } from "@/lib/node-flow-film-export";
import type { NodeFlowTimelineAudioUpload, NodeFlowTimelineExport } from "./timeline";

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const BASE_VIDEO: NodeFlowVideoDraft = {
  model: "veo-3.1-fast-generate-preview",
  mode: "text",
  duration: 4,
  aspectRatio: "16:9",
};

const changedDocuments: NodeFlowDocument[] = [];

function videoNode(
  id: string,
  position: { x: number; y: number },
  options: { title?: string; duration?: number; media?: NodeFlowNode["media"] } = {},
): NodeFlowNode {
  const node = createNodeFlowNode("video", position, {
    id,
    title: options.title ?? id,
    prompt: `Prompt ${id}`,
    video: { ...BASE_VIDEO, duration: options.duration ?? BASE_VIDEO.duration },
  });
  if (options.media) node.media = options.media;
  return node;
}

function documentWith(nodes: NodeFlowNode[]): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  return document;
}

/** Reading order: opening (y0), second (y100/x400), closing (y100/x800); 4 + 6 + 5 = 15s. */
function threeShotDocument(): NodeFlowDocument {
  return documentWith([
    videoNode("shot-b", { x: 400, y: 100 }, { title: "Second shot", duration: 6 }),
    videoNode(
      "shot-a",
      { x: 0, y: 0 },
      {
        title: "Opening shot",
        media: { id: "media-1", url: "https://cdn.example.com/opening.mp4" },
      },
    ),
    videoNode("shot-c", { x: 800, y: 100 }, { title: "Closing shot", duration: 5 }),
  ]);
}

/** The same film with an already-persisted timeline (editing tests assume one). */
function normalizedThreeShotDocument(): NodeFlowDocument {
  const document = threeShotDocument();
  return {
    ...document,
    timeline: {
      shots: [{ nodeId: "shot-a" }, { nodeId: "shot-b" }, { nodeId: "shot-c" }],
      transition: "cut",
    },
  };
}

/** The persisted film with narration on two shots (subtitle track fixture). */
function narratedThreeShotDocument(): NodeFlowDocument {
  const document = normalizedThreeShotDocument();
  return {
    ...document,
    timeline: {
      transition: "cut",
      shots: [
        { nodeId: "shot-a", narration: "Opening narration." },
        { nodeId: "shot-b" },
        { nodeId: "shot-c", narration: "Closing narration." },
      ],
    },
  };
}

function timelineElement(document: NodeFlowDocument, overrides: Record<string, unknown> = {}) {
  return React.createElement(
    I18nextProvider,
    { i18n },
    React.createElement(NodeFlowTimeline, {
      document,
      onChange: (next: NodeFlowDocument) => changedDocuments.push(next),
      ...overrides,
    } as never),
  );
}

function renderTimeline(document: NodeFlowDocument, overrides: Record<string, unknown> = {}) {
  return render(timelineElement(document, overrides));
}

/** happy-dom file-input change: the DOM `files` list must be replaced before dispatching. */
function chooseFile(input: HTMLInputElement, file: File) {
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  fireEvent.change(input);
}
function audioFile(name = "track.mp3", type = "audio/mpeg") {
  return new File(["audio-bytes"], name, { type });
}
function openPanel() {
  fireEvent.click(window.document.querySelector("[data-timeline-trigger]") as Element);
}

function rows(container: HTMLElement) {
  return [...container.querySelectorAll("[data-timeline-shot-index]")];
}

function exportResult(overrides: Partial<NodeFlowFilmExportResult> = {}): NodeFlowFilmExportResult {
  return {
    blob: new Blob([new Uint8Array(1_048_576)], { type: "video/webm" }),
    mimeType: "video/webm",
    durationSeconds: 15,
    width: 1280,
    height: 720,
    ...overrides,
  };
}

beforeEach(() => {
  changedDocuments.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("the trigger toggles a panel; an empty canvas shows the empty state and disables export", () => {
  const { container } = renderTimeline(createNodeFlowDocument());
  assert.equal(container.querySelector("[data-timeline-panel]"), null);
  openPanel();
  assert.ok(container.querySelector("[data-timeline-panel]"));
  assert.equal(screen.getByText(nodeFlowEn.timeline.empty).textContent, nodeFlowEn.timeline.empty);
  assert.equal(rows(container).length, 0);
  assert.equal(
    container.querySelector("[data-timeline-total]")?.getAttribute("data-timeline-total"),
    "0.0s",
  );
  assert.equal(
    (container.querySelector("[data-timeline-export]") as HTMLButtonElement).disabled,
    true,
  );
  fireEvent.click(container.querySelector("[data-timeline-close]") as Element);
  assert.equal(container.querySelector("[data-timeline-panel]"), null);
});

test("opening the panel never writes a default timeline (read-only until an edit)", () => {
  const { container } = renderTimeline(threeShotDocument());
  openPanel();
  assert.equal(rows(container).length, 3);
  assert.equal(changedDocuments.length, 0);
  fireEvent.click(container.querySelector("[data-timeline-close]") as Element);
  openPanel();
  assert.equal(changedDocuments.length, 0);
});

test("three video nodes render in reading order with per-shot and total durations", () => {
  const { container } = renderTimeline(threeShotDocument());
  openPanel();
  const shotRows = rows(container);
  assert.deepEqual(
    shotRows.map((row) => row.getAttribute("data-timeline-shot-index")),
    ["1", "2", "3"],
  );
  assert.match(shotRows[0]?.textContent ?? "", /Opening shot/);
  assert.match(shotRows[1]?.textContent ?? "", /Second shot/);
  assert.match(shotRows[2]?.textContent ?? "", /Closing shot/);
  assert.match(shotRows[0]?.textContent ?? "", /4\.0s/);
  assert.match(shotRows[1]?.textContent ?? "", /6\.0s/);
  assert.match(shotRows[2]?.textContent ?? "", /5\.0s/);
  assert.equal(
    container.querySelector("[data-timeline-total]")?.getAttribute("data-timeline-total"),
    "15.0s",
  );
  assert.match(
    container.querySelector("[data-timeline-total]")?.textContent ?? "",
    /3 shots · 15\.0s/,
  );
  assert.equal(shotRows[0]?.querySelectorAll("video").length, 1);
});

test("move buttons reorder shots and disable at the list boundaries", () => {
  const document = normalizedThreeShotDocument();
  const { container } = renderTimeline(document);
  openPanel();
  const shotRows = rows(container);
  const firstRow = shotRows[0] as HTMLElement;
  const lastRow = shotRows[2] as HTMLElement;
  const middleRow = shotRows[1] as HTMLElement;
  assert.equal(
    (firstRow.querySelector('[data-timeline-move="up"]') as HTMLButtonElement).disabled,
    true,
  );
  assert.equal(
    (lastRow.querySelector('[data-timeline-move="down"]') as HTMLButtonElement).disabled,
    true,
  );
  fireEvent.click(middleRow.querySelector('[data-timeline-move="up"]') as Element);
  assert.equal(changedDocuments.length, 1);
  const next = changedDocuments[0]!;
  assert.deepEqual(
    buildNodeFlowTimeline(next).shots.map((shot) => shot.title),
    ["Second shot", "Opening shot", "Closing shot"],
  );
  // The write-back touches only the timeline slice; nodes/edges/runs keep their references.
  assert.equal(next.nodes, document.nodes);
  assert.equal(next.edges, document.edges);
  assert.equal(next.runs, document.runs);
  assert.deepEqual(
    next.timeline?.shots.map((shot) => shot.nodeId),
    ["shot-b", "shot-a", "shot-c"],
  );
});

test("valid trim edits write back and invalid trims are ignored", () => {
  const view = renderTimeline(normalizedThreeShotDocument());
  openPanel();
  let firstRow = rows(view.container)[0] as HTMLElement;
  const start = firstRow.querySelector("[data-timeline-trim-start]") as HTMLInputElement;
  assert.equal(start.getAttribute("step"), "0.1");
  assert.equal(start.getAttribute("min"), "0");
  fireEvent.change(start, { target: { value: "1.5" } });
  assert.equal(changedDocuments.length, 1);
  const next = changedDocuments[0]!;
  assert.equal(buildNodeFlowTimeline(next).shots[0]?.trimStart, 1.5);
  assert.equal(next.timeline?.shots[0]?.trimStart, 1.5);
  // The panel rerenders from the committed document: the reversed window is now measurable.
  view.rerender(timelineElement(next));
  firstRow = rows(view.container)[0] as HTMLElement;
  const end = firstRow.querySelector("[data-timeline-trim-end]") as HTMLInputElement;
  assert.equal(
    (firstRow.querySelector("[data-timeline-trim-start]") as HTMLInputElement).value,
    "1.5",
  );
  // Negative, empty and reversed windows must not commit.
  fireEvent.change(firstRow.querySelector("[data-timeline-trim-start]") as Element, {
    target: { value: "-2" },
  });
  fireEvent.change(firstRow.querySelector("[data-timeline-trim-start]") as Element, {
    target: { value: "" },
  });
  fireEvent.change(end, { target: { value: "0.5" } });
  assert.equal(changedDocuments.length, 1);
});

test("the transition segment writes the persisted transition", () => {
  const { container } = renderTimeline(normalizedThreeShotDocument());
  openPanel();
  const cut = container.querySelector('[data-timeline-transition="cut"]') as HTMLButtonElement;
  const fade = container.querySelector('[data-timeline-transition="fade"]') as HTMLButtonElement;
  assert.equal(cut.getAttribute("data-active"), "true");
  assert.equal(cut.getAttribute("aria-pressed"), "true");
  fireEvent.click(fade);
  assert.equal(changedDocuments.length, 1);
  const next = changedDocuments[0]!;
  assert.equal(buildNodeFlowTimeline(next).transition, "fade");
  assert.equal(next.timeline?.transition, "fade");
});

test("export reports progress, then duration, size and a download link", async () => {
  const createObjectUrl = URL.createObjectURL;
  URL.createObjectURL = () => "blob:film-export";
  let resolveExport: ((result: NodeFlowFilmExportResult) => void) | null = null;
  const onExport: NodeFlowTimelineExport = (plan, onProgress) => {
    onProgress?.({
      phase: "loading",
      completedSeconds: 0,
      totalSeconds: plan.totalSeconds,
      shotIndex: 0,
      shotCount: plan.shots.length,
    });
    onProgress?.({
      phase: "rendering",
      completedSeconds: 12.3,
      totalSeconds: plan.totalSeconds,
      shotIndex: 1,
      shotCount: plan.shots.length,
    });
    return new Promise((resolve) => {
      resolveExport = resolve;
    });
  };
  try {
    const view = renderTimeline(normalizedThreeShotDocument(), { onExport });
    const { container } = view;
    openPanel();
    const button = container.querySelector("[data-timeline-export]") as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(button);
    });
    assert.equal(button.disabled, true);
    assert.equal(button.textContent, nodeFlowEn.timeline.exporting);
    const progress = container.querySelector("[data-timeline-progress]") as HTMLElement;
    assert.ok(progress);
    assert.equal(progress.getAttribute("role"), "progressbar");
    assert.match(progress.textContent ?? "", /Rendered 12\.3\/15\.0s/);
    await act(async () => {
      resolveExport?.(exportResult());
    });
    const result = container.querySelector("[data-timeline-result]") as HTMLElement;
    assert.ok(result);
    assert.match(result.textContent ?? "", /15\.0s · 1\.0 MB/);
    const link = result.querySelector("a") as HTMLAnchorElement;
    assert.equal(link.getAttribute("href"), "blob:film-export");
    assert.equal(link.getAttribute("download"), "berryon-film-15s.webm");
    assert.equal(link.textContent, nodeFlowEn.timeline.download);
    assert.equal(button.disabled, false);
    assert.equal(button.textContent, nodeFlowEn.timeline.export);
    assert.equal(container.querySelector("[data-timeline-progress]"), null);
    view.unmount();
  } finally {
    URL.createObjectURL = createObjectUrl;
  }
});

test("a rejected export shows the error alert and restores the export button", async () => {
  const onExport: NodeFlowTimelineExport = () => Promise.reject(new Error("recorder missing"));
  const { container } = renderTimeline(threeShotDocument(), { onExport });
  openPanel();
  const button = container.querySelector("[data-timeline-export]") as HTMLButtonElement;
  await act(async () => {
    fireEvent.click(button);
  });
  const alert = container.querySelector("[data-timeline-error]") as HTMLElement;
  assert.ok(alert);
  assert.equal(alert.getAttribute("role"), "alert");
  assert.equal(alert.textContent, nodeFlowEn.timeline.exportFailed);
  assert.equal(container.querySelector("[data-timeline-result]"), null);
  assert.equal(container.querySelector("[data-timeline-progress]"), null);
  assert.equal(button.disabled, false);
  assert.equal(button.textContent, nodeFlowEn.timeline.export);
});

test("the export object URL stays live while shown and is revoked on replace and unmount", async () => {
  const createObjectUrl = URL.createObjectURL;
  const revokeObjectUrl = URL.revokeObjectURL;
  const created: string[] = [];
  const revoked: string[] = [];
  URL.createObjectURL = () => {
    const url = `blob:film-${created.length + 1}`;
    created.push(url);
    return url;
  };
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };
  const onExport: NodeFlowTimelineExport = () => Promise.resolve(exportResult());
  try {
    const view = renderTimeline(normalizedThreeShotDocument(), { onExport });
    const { container } = view;
    openPanel();
    const button = container.querySelector("[data-timeline-export]") as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(button);
    });
    assert.deepEqual(created, ["blob:film-1"]);
    // D1 regression: the URL backing the visible result must not be revoked on first render.
    assert.deepEqual(revoked, []);
    assert.equal(
      (container.querySelector("[data-timeline-result] a") as HTMLAnchorElement).getAttribute(
        "href",
      ),
      "blob:film-1",
    );
    // Replacing the result revokes only the previous URL.
    await act(async () => {
      fireEvent.click(button);
    });
    assert.deepEqual(revoked, ["blob:film-1"]);
    assert.equal(
      (container.querySelector("[data-timeline-result] a") as HTMLAnchorElement).getAttribute(
        "href",
      ),
      "blob:film-2",
    );
    view.unmount();
    assert.deepEqual(revoked, ["blob:film-1", "blob:film-2"]);
  } finally {
    URL.createObjectURL = createObjectUrl;
    URL.revokeObjectURL = revokeObjectUrl;
  }
});

test("the download link points at a live object URL and dispatches its click", async () => {
  const onExport: NodeFlowTimelineExport = () => Promise.resolve(exportResult());
  const view = renderTimeline(normalizedThreeShotDocument(), { onExport });
  const { container } = view;
  openPanel();
  const button = container.querySelector("[data-timeline-export]") as HTMLButtonElement;
  await act(async () => {
    fireEvent.click(button);
  });
  const link = container.querySelector("[data-timeline-result] a") as HTMLAnchorElement;
  assert.match(link.getAttribute("href") ?? "", /^blob:nodedata:/);
  assert.ok((link.getAttribute("download") ?? "").startsWith("berryon-film-"));
  let clicks = 0;
  link.addEventListener("click", () => {
    clicks += 1;
  });
  assert.doesNotThrow(() => {
    fireEvent.click(link);
  });
  assert.equal(clicks, 1);
  view.unmount();
});

test("narration edits write back without touching the trim window", () => {
  const view = renderTimeline(narratedThreeShotDocument());
  openPanel();
  const firstRow = rows(view.container)[0] as HTMLElement;
  const input = firstRow.querySelector("[data-timeline-narration]") as HTMLInputElement;
  assert.equal(input.value, "Opening narration.");
  assert.equal(input.getAttribute("maxlength"), "300");
  assert.equal(input.getAttribute("placeholder"), nodeFlowEn.timeline.narrationPlaceholder);
  fireEvent.change(input, { target: { value: "New line for the opening shot" } });
  assert.equal(changedDocuments.length, 1);
  const next = changedDocuments[0]!;
  assert.equal(next.timeline?.shots[0]?.narration, "New line for the opening shot");
  // Narration must not disturb the persisted trim window or the neighbouring shots.
  assert.equal(next.timeline?.shots[0]?.trimStart, 0);
  assert.equal(next.timeline?.shots[0]?.trimEnd, 4);
  assert.equal(buildNodeFlowTimeline(next).shots[0]?.duration, 4);
  assert.equal(next.timeline?.shots[2]?.narration, "Closing narration.");
  // Clearing removes the narration from the persisted shot.
  view.rerender(timelineElement(next));
  const clearedInput = rows(view.container)[0]?.querySelector(
    "[data-timeline-narration]",
  ) as HTMLInputElement;
  fireEvent.change(clearedInput, { target: { value: "" } });
  assert.equal(changedDocuments.length, 2);
  assert.equal(changedDocuments[1]?.timeline?.shots[0]?.narration ?? "", "");
  // An over-limit draft is never committed.
  fireEvent.change(clearedInput, { target: { value: "x".repeat(301) } });
  assert.equal(changedDocuments.length, 2);
});

test("the SRT button downloads the subtitles built from the latest plan", async () => {
  const silent = renderTimeline(normalizedThreeShotDocument());
  openPanel();
  assert.equal(
    (silent.container.querySelector("[data-timeline-srt]") as HTMLButtonElement).disabled,
    true,
  );
  silent.unmount();
  const createObjectUrl = URL.createObjectURL;
  const revokeObjectUrl = URL.revokeObjectURL;
  const anchorClick = window.HTMLAnchorElement.prototype.click;
  const createdUrls: string[] = [];
  const createdBlobs: Blob[] = [];
  const revoked: string[] = [];
  const clickedAnchors: HTMLAnchorElement[] = [];
  URL.createObjectURL = (blob: Blob) => {
    const url = `blob:srt-${createdUrls.length + 1}`;
    createdUrls.push(url);
    createdBlobs.push(blob);
    return url;
  };
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };
  window.HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    clickedAnchors.push(this);
  };
  try {
    const view = renderTimeline(narratedThreeShotDocument());
    openPanel();
    const button = view.container.querySelector("[data-timeline-srt]") as HTMLButtonElement;
    assert.equal(button.disabled, false);
    assert.equal(button.textContent, nodeFlowEn.timeline.exportSrt);
    fireEvent.click(button);
    assert.equal(createdUrls.length, 1);
    assert.match(createdBlobs[0]?.type ?? "", /subrip/);
    const srtText = await createdBlobs[0]?.text();
    assert.match(srtText ?? "", /Opening narration\./);
    assert.match(srtText ?? "", /Closing narration\./);
    // The generated URL backs both the rendered link and the programmatic download anchor.
    const link = view.container.querySelector("[data-timeline-srt-link]") as HTMLAnchorElement;
    assert.equal(link.getAttribute("href"), "blob:srt-1");
    assert.equal(link.getAttribute("download"), "berryon-film-15.0s.srt");
    assert.equal(clickedAnchors.length, 1);
    assert.equal(clickedAnchors[0]?.getAttribute("href"), "blob:srt-1");
    assert.equal(clickedAnchors[0]?.getAttribute("download"), "berryon-film-15.0s.srt");
    // Keep the displayed URL alive; replacing it revokes only the previous file.
    assert.deepEqual(revoked, []);
    fireEvent.click(button);
    assert.equal(createdUrls.length, 2);
    assert.deepEqual(revoked, ["blob:srt-1"]);
    assert.equal(
      (view.container.querySelector("[data-timeline-srt-link]") as HTMLAnchorElement).getAttribute(
        "href",
      ),
      "blob:srt-2",
    );
    view.unmount();
    assert.deepEqual(revoked, ["blob:srt-1", "blob:srt-2"]);
  } finally {
    URL.createObjectURL = createObjectUrl;
    URL.revokeObjectURL = revokeObjectUrl;
    window.HTMLAnchorElement.prototype.click = anchorClick;
  }
});

test("the audio section shows the default soundtrack settings", () => {
  const { container } = renderTimeline(normalizedThreeShotDocument());
  openPanel();
  const select = container.querySelector("[data-timeline-music]") as HTMLSelectElement;
  assert.ok(select);
  assert.equal(select.value, "none");
  assert.equal(select.getAttribute("aria-label"), nodeFlowEn.timeline.audioTitle);
  assert.deepEqual(
    [...select.options].map((option) => option.value),
    ["none", "rain-ambient", "soft-pulse", "night-air"],
  );
  assert.deepEqual(
    [...select.options].map((option) => option.textContent),
    [
      nodeFlowEn.timeline.musicNone,
      nodeFlowEn.timeline.musicRain,
      nodeFlowEn.timeline.musicSoftPulse,
      nodeFlowEn.timeline.musicNightAir,
    ],
  );
  const musicVolume = container.querySelector("[data-timeline-music-volume]") as HTMLInputElement;
  assert.equal(musicVolume.value, "35");
  assert.equal(musicVolume.disabled, true);
  assert.equal(musicVolume.getAttribute("min"), "0");
  assert.equal(musicVolume.getAttribute("max"), "100");
  assert.equal(musicVolume.getAttribute("step"), "1");
  assert.equal(container.querySelector("[data-timeline-music-volume-value]")?.textContent, "35%");
  const shotVolume = container.querySelector("[data-timeline-shot-volume]") as HTMLInputElement;
  assert.equal(shotVolume.value, "100");
  assert.equal(shotVolume.disabled, false);
  assert.equal(container.querySelector("[data-timeline-shot-volume-value]")?.textContent, "100%");
  const duck = container.querySelector("[data-timeline-duck]") as HTMLInputElement;
  assert.equal(duck.checked, true);
  assert.equal(duck.disabled, true);
  assert.equal(duck.getAttribute("aria-label"), nodeFlowEn.timeline.duckMusic);
});

test("choosing a music track enables and persists the music controls", () => {
  const view = renderTimeline(normalizedThreeShotDocument());
  openPanel();
  const select = view.container.querySelector("[data-timeline-music]") as HTMLSelectElement;
  fireEvent.change(select, { target: { value: "soft-pulse" } });
  assert.equal(changedDocuments.length, 1);
  const selected = changedDocuments[0]!;
  assert.equal(selected.timeline?.audio?.musicTrack, "soft-pulse");
  assert.equal(nodeFlowDocumentSchema.safeParse(selected).success, true);
  // The committed document enables the dependent controls.
  view.rerender(timelineElement(selected));
  const musicVolume = view.container.querySelector(
    "[data-timeline-music-volume]",
  ) as HTMLInputElement;
  const duck = view.container.querySelector("[data-timeline-duck]") as HTMLInputElement;
  assert.equal(musicVolume.disabled, false);
  assert.equal(duck.disabled, false);
  // Slider percent → persisted 0..1 mapping.
  fireEvent.change(musicVolume, { target: { value: "50" } });
  const volumeDoc = changedDocuments.at(-1)!;
  assert.equal(volumeDoc.timeline?.audio?.musicVolume, 0.5);
  assert.equal(volumeDoc.timeline?.audio?.musicTrack, "soft-pulse");
  assert.equal(nodeFlowDocumentSchema.safeParse(volumeDoc).success, true);
  // Re-render from the committed document before toggling ducking (the panel follows the commit).
  view.rerender(timelineElement(volumeDoc));
  assert.equal(
    (view.container.querySelector("[data-timeline-music-volume]") as HTMLInputElement).value,
    "50",
  );
  assert.equal(
    view.container.querySelector("[data-timeline-music-volume-value]")?.textContent,
    "50%",
  );
  fireEvent.click(view.container.querySelector("[data-timeline-duck]") as Element);
  const duckDoc = changedDocuments.at(-1)!;
  assert.equal(duckDoc.timeline?.audio?.duckMusic, false);
  assert.equal(duckDoc.timeline?.audio?.musicVolume, 0.5);
});

test("shot volume writes independently and soundtrack edits keep narration and trims", () => {
  const view = renderTimeline(narratedThreeShotDocument());
  openPanel();
  const shotVolume = view.container.querySelector(
    "[data-timeline-shot-volume]",
  ) as HTMLInputElement;
  assert.equal(shotVolume.disabled, false);
  fireEvent.change(shotVolume, { target: { value: "25" } });
  assert.equal(changedDocuments.length, 1);
  const next = changedDocuments[0]!;
  assert.equal(next.timeline?.audio?.shotAudioVolume, 0.25);
  assert.equal(next.timeline?.audio?.musicTrack ?? "none", "none");
  assert.equal(next.timeline?.shots[0]?.narration, "Opening narration.");
  assert.equal(next.timeline?.transition, "cut");
  assert.equal(buildNodeFlowTimeline(next).shots[0]?.trimStart, 0);
  assert.equal(buildNodeFlowTimeline(next).shots[0]?.trimEnd, 4);
  assert.equal(nodeFlowDocumentSchema.safeParse(next).success, true);
});

test("default soundtrack settings are omitted from the persisted timeline", () => {
  const view = renderTimeline(normalizedThreeShotDocument());
  openPanel();
  fireEvent.change(view.container.querySelector("[data-timeline-music]") as Element, {
    target: { value: "night-air" },
  });
  const withMusic = changedDocuments.at(-1)!;
  assert.equal(withMusic.timeline?.audio?.musicTrack, "night-air");
  view.rerender(timelineElement(withMusic));
  fireEvent.change(view.container.querySelector("[data-timeline-music]") as Element, {
    target: { value: "none" },
  });
  const backToDefaults = changedDocuments.at(-1)!;
  assert.equal(nodeFlowDocumentSchema.safeParse(backToDefaults).success, true);
  // The lib persists audio only when it differs from NODE_FLOW_MUSIC_DEFAULTS.
  assert.equal(backToDefaults.timeline?.audio, undefined);
});

function q<T extends Element>(container: HTMLElement, selector: string): T {
  return container.querySelector(selector) as T;
}

function spyInputClick() {
  const clicked: HTMLInputElement[] = [];
  const original = window.HTMLInputElement.prototype.click;
  window.HTMLInputElement.prototype.click = function (this: HTMLInputElement) {
    clicked.push(this);
  };
  return {
    clicked,
    restore: () => {
      window.HTMLInputElement.prototype.click = original;
    },
  };
}

test("custom music uploads persist the file and clear back to the built-in tracks", async () => {
  const uploads: Array<{ file: File; target: unknown }> = [];
  const onUploadAudio: NodeFlowTimelineAudioUpload = async (file, target) => {
    uploads.push({ file, target });
    return { url: "https://cdn.berryon.art/music/custom.mp3", name: "My Song.mp3" };
  };
  const view = renderTimeline(normalizedThreeShotDocument(), { onUploadAudio });
  openPanel();
  const select = q<HTMLSelectElement>(view.container, "[data-timeline-music]");
  assert.equal(select.disabled, false);
  const button = q<HTMLButtonElement>(view.container, "[data-timeline-music-upload]");
  assert.equal(button.disabled, false);
  assert.equal(button.textContent, nodeFlowEn.timeline.uploadMusic);
  const input = q<HTMLInputElement>(view.container, "[data-timeline-music-upload-input]");
  assert.equal(input.type, "file");
  assert.equal(input.accept, "audio/*");
  // The visible button opens the hidden picker.
  const picker = spyInputClick();
  try {
    fireEvent.click(button);
  } finally {
    picker.restore();
  }
  assert.equal(picker.clicked[0], input);
  const file = audioFile("My Song.mp3");
  await act(async () => {
    chooseFile(input, file);
  });
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0]?.file, file);
  assert.deepEqual(uploads[0]?.target, { kind: "music" });
  const next = changedDocuments.at(-1)!;
  assert.equal(next.timeline?.audio?.musicUrl, "https://cdn.berryon.art/music/custom.mp3");
  assert.equal(next.timeline?.audio?.musicName, "My Song.mp3");
  assert.equal(nodeFlowDocumentSchema.safeParse(next).success, true);
  // Custom music keeps the built-in select in the DOM but disabled; clear returns to it.
  view.rerender(timelineElement(next, { onUploadAudio }));
  assert.equal(q<HTMLSelectElement>(view.container, "[data-timeline-music]").disabled, true);
  assert.equal(
    q<HTMLElement>(view.container, "[data-timeline-music-custom]").textContent,
    "My Song.mp3",
  );
  fireEvent.click(q<HTMLElement>(view.container, "[data-timeline-music-clear]"));
  const cleared = changedDocuments.at(-1)!;
  assert.equal(cleared.timeline?.audio?.musicUrl ?? null, null);
  assert.equal(nodeFlowDocumentSchema.safeParse(cleared).success, true);
  view.rerender(timelineElement(cleared));
  assert.equal(q<HTMLSelectElement>(view.container, "[data-timeline-music]").disabled, false);
  assert.equal(view.container.querySelector("[data-timeline-music-custom]"), null);
});

test("voiceover upload targets its shot and clear removes it", async () => {
  const uploads: Array<{ file: File; target: unknown }> = [];
  const onUploadAudio: NodeFlowTimelineAudioUpload = async (file, target) => {
    uploads.push({ file, target });
    return { url: "https://cdn.berryon.art/voiceover/shot-a.m4a", name: "VO shot a.m4a" };
  };
  const view = renderTimeline(narratedThreeShotDocument(), { onUploadAudio });
  openPanel();
  const firstRow = rows(view.container)[0] as HTMLElement;
  assert.equal(q<HTMLButtonElement>(firstRow, "[data-timeline-voiceover-upload]").disabled, false);
  const input = q<HTMLInputElement>(firstRow, "[data-timeline-voiceover-upload-input]");
  assert.equal(input.type, "file");
  assert.equal(input.accept, "audio/*");
  await act(async () => {
    chooseFile(input, audioFile("vo.m4a", "audio/mp4"));
  });
  assert.deepEqual(uploads[0]?.target, { kind: "voiceover", nodeId: "shot-a" });
  const next = changedDocuments.at(-1)!;
  assert.equal(
    next.timeline?.shots[0]?.voiceoverUrl,
    "https://cdn.berryon.art/voiceover/shot-a.m4a",
  );
  assert.equal(next.timeline?.shots[0]?.voiceoverName, "VO shot a.m4a");
  // Narration and trim windows are untouched by a voiceover upload.
  assert.equal(next.timeline?.shots[0]?.narration, "Opening narration.");
  assert.equal(next.timeline?.shots[0]?.trimStart, 0);
  assert.equal(next.timeline?.shots[0]?.trimEnd, 4);
  assert.equal(nodeFlowDocumentSchema.safeParse(next).success, true);
  view.rerender(timelineElement(next, { onUploadAudio }));
  const updatedRow = rows(view.container)[0] as HTMLElement;
  assert.equal(
    q<HTMLElement>(updatedRow, "[data-timeline-voiceover]").textContent,
    "VO shot a.m4a",
  );
  fireEvent.click(q<HTMLElement>(updatedRow, "[data-timeline-voiceover-clear]"));
  const cleared = changedDocuments.at(-1)!;
  assert.equal(cleared.timeline?.shots[0]?.voiceoverUrl ?? null, null);
  assert.equal(nodeFlowDocumentSchema.safeParse(cleared).success, true);
});

test("upload failures surface inline alerts without changing the document", async () => {
  const failing: NodeFlowTimelineAudioUpload = () => Promise.reject(new Error("network"));
  const view = renderTimeline(narratedThreeShotDocument(), { onUploadAudio: failing });
  openPanel();
  await act(async () => {
    chooseFile(
      q<HTMLInputElement>(view.container, "[data-timeline-music-upload-input]"),
      audioFile(),
    );
  });
  const musicAlert = q<HTMLElement>(view.container, "[data-timeline-music-upload-error]");
  assert.equal(musicAlert.getAttribute("role"), "alert");
  assert.equal(musicAlert.textContent, nodeFlowEn.timeline.uploadFailed);
  assert.equal(changedDocuments.length, 0);
  const firstRow = rows(view.container)[0] as HTMLElement;
  await act(async () => {
    chooseFile(
      q<HTMLInputElement>(firstRow, "[data-timeline-voiceover-upload-input]"),
      audioFile("vo.m4a", "audio/mp4"),
    );
  });
  assert.equal(
    q<HTMLElement>(rows(view.container)[0] as HTMLElement, "[data-timeline-voiceover-upload-error]")
      .textContent,
    nodeFlowEn.timeline.uploadFailed,
  );
});

test("upload buttons stay disabled without an injected uploader", () => {
  const view = renderTimeline(normalizedThreeShotDocument());
  openPanel();
  assert.equal(q<HTMLButtonElement>(view.container, "[data-timeline-music-upload]").disabled, true);
  const firstRow = rows(view.container)[0] as HTMLElement;
  assert.equal(q<HTMLButtonElement>(firstRow, "[data-timeline-voiceover-upload]").disabled, true);
});
