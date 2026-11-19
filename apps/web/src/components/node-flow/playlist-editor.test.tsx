import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach, mock } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument, type NodeFlowNode } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { createPortal } = await import("react-dom");
const { act, cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { createNodeFlowHistory } = await import("@/lib/node-flow-history");
const {
  buildNodeFlowPlaylistPlan,
  createNodeFlowPlaylist,
  getNodeFlowPlaylistClips,
  getNodeFlowPlaylistSummary,
  removeNodeFlowPlaylistClip,
} = await import("@/lib/node-flow-playlist");
const { NodeFlowPlaylistEditor } = await import("./playlist-editor");
const { NodeFlowPlaylistNodeCard } = await import("./playlist-node");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const CDN = "https://img.berryon.ai";
const closed: number[] = [];

function videoNode(id: string, x: number, duration: number): NodeFlowNode {
  const node = createNodeFlowNode(
    "video",
    { x, y: 0 },
    {
      id,
      title: id,
      prompt: `Prompt ${id}`,
      video: {
        model: "veo-3.1-fast-generate-preview",
        mode: "text",
        duration,
        aspectRatio: "16:9",
      },
    },
  );
  node.media = { id: `media-${id}`, url: `${CDN}/${id}.mp4` };
  return node;
}

function playlistDocument(durations = [4, 6, 5]) {
  const document = createNodeFlowDocument();
  const ids = durations.map((duration, index) => {
    const node = videoNode(`clip-${index + 1}`, index * 400, duration);
    document.nodes.push(node);
    return node.id;
  });
  document.nodes.push(videoNode("extra-1", 1600, 3), videoNode("extra-2", 2000, 2));
  const created = createNodeFlowPlaylist(document, ids, {
    id: "playlist-1",
    title: "Opening cut",
    position: { x: 800, y: 0 },
  });
  assert.ok(created.playlistId);
  return { document: created.document, playlistId: created.playlistId };
}

function createFakeEditor(document: NodeFlowDocument) {
  let current = document;
  const commits: NodeFlowDocument[] = [];
  const history = createNodeFlowHistory();
  const commit = mock.fn(
    (update: (value: NodeFlowDocument) => NodeFlowDocument, group?: string) => {
      const next = update(current);
      if (next === current) return false;
      history.record(current, next, group);
      current = next;
      commits.push(next);
      return true;
    },
  );
  return {
    editor: { selectedIds: [] as string[], commit },
    commits,
    history,
    get current() {
      return current;
    },
  };
}

type FakeEditorState = ReturnType<typeof createFakeEditor>;

function editorElement(
  document: NodeFlowDocument,
  editor: unknown,
  playlistId: string,
  overrides: Record<string, unknown> = {},
) {
  return React.createElement(
    I18nextProvider,
    { i18n },
    React.createElement(NodeFlowPlaylistEditor, {
      document,
      editor,
      playlistId,
      onClose: () => closed.push(1),
      ...overrides,
    } as never),
  );
}

function renderEditor(
  document: NodeFlowDocument,
  editor: unknown,
  playlistId: string,
  overrides: Record<string, unknown> = {},
) {
  return render(editorElement(document, editor, playlistId, overrides));
}

function renderEditorAtMidpoint() {
  const { document, playlistId } = playlistDocument([4, 4]);
  const fake = createFakeEditor(document);
  const view = renderEditor(document, fake.editor, playlistId);
  const video = view.container.querySelector("video")!;
  video.currentTime = 2;
  return { document, playlistId, fake, view, video };
}

function clipRows(container: HTMLElement) {
  return [...container.querySelectorAll("[data-playlist-clip]")];
}

function setSelection(fake: FakeEditorState, ids: string[]) {
  fake.editor.selectedIds = ids;
}

function clipRecord(fake: FakeEditorState, playlistId: string, index: number) {
  return fake.current.nodes.find((node) => node.id === playlistId)?.playlist?.clips[index];
}

function withDuplicateClip(document: NodeFlowDocument, playlistId: string): NodeFlowDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === playlistId
        ? {
            ...node,
            playlist: {
              clips: [
                { nodeId: "clip-1", trimStart: 0, trimEnd: 4 },
                { nodeId: "clip-2", trimStart: 0, trimEnd: 6 },
                { nodeId: "clip-1", trimStart: 1, trimEnd: 3 },
              ],
            },
          }
        : node,
    ),
  };
}

beforeEach(() => {
  closed.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("the editor shows the clip summary and one row per clip", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const { container } = renderEditor(fake.current, fake.editor, playlistId);
  assert.equal(
    container.querySelector("[data-playlist-summary]")?.textContent,
    `${nodeFlowEn.playlist.clips.replace("{{count}}", "3")} · ${nodeFlowEn.playlist.total.replace("{{seconds}}", "15.0")}`,
  );
  const rows = clipRows(container);
  assert.equal(rows.length, 3);
  assert.match(rows[0]?.textContent ?? "", /clip-1/);
  assert.match(rows[0]?.textContent ?? "", /4\.00s/);
  assert.equal(
    (container.querySelector("[data-playlist-preview]") as HTMLVideoElement).getAttribute("src"),
    `${CDN}/clip-1.mp4`,
  );
});

test("move up/down reorders the playlist clips", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const view = renderEditor(fake.current, fake.editor, playlistId);
  fireEvent.click(clipRows(view.container)[1]?.querySelector("[data-playlist-move-up]") as Element);
  assert.equal(fake.commits.length, 1);
  const clips = getNodeFlowPlaylistClips(fake.current, playlistId);
  assert.deepEqual(
    clips.map((clip) => clip.nodeId),
    ["clip-2", "clip-1", "clip-3"],
  );
  fireEvent.click(
    clipRows(view.container)[0]?.querySelector("[data-playlist-move-down]") as Element,
  );
  assert.deepEqual(
    getNodeFlowPlaylistClips(fake.current, playlistId).map((clip) => clip.nodeId),
    ["clip-1", "clip-2", "clip-3"],
  );
});

test("trim inputs commit clamped trim windows", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const view = renderEditor(fake.current, fake.editor, playlistId);
  const clipTrim = (index: number) =>
    fake.current.nodes.find((node) => node.id === playlistId)?.playlist?.clips[index];
  fireEvent.change(
    clipRows(view.container)[0]?.querySelector("[data-playlist-clip-trim-end]") as Element,
    { target: { value: "2.5" } },
  );
  assert.equal(fake.commits.length, 1);
  assert.equal(clipTrim(0)?.trimEnd, 2.5);
  // The panel follows the committed document before the next edit.
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  fireEvent.change(
    clipRows(view.container)[0]?.querySelector("[data-playlist-clip-trim-start]") as Element,
    { target: { value: "1.5" } },
  );
  assert.equal(clipTrim(0)?.trimStart, 1.5);
  assert.equal(clipTrim(0)?.trimEnd, 2.5);
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  // An over-range end clamps to the source duration (4s).
  fireEvent.change(
    clipRows(view.container)[0]?.querySelector("[data-playlist-clip-trim-end]") as Element,
    { target: { value: "99" } },
  );
  assert.equal(clipTrim(0)?.trimEnd, 4);
  // Empty/invalid drafts never commit.
  const commits = fake.commits.length;
  fireEvent.change(
    clipRows(view.container)[0]?.querySelector("[data-playlist-clip-trim-start]") as Element,
    { target: { value: "" } },
  );
  assert.equal(fake.commits.length, commits);
});

test("removing a clip updates the playlist and the summary", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const view = renderEditor(fake.current, fake.editor, playlistId);
  fireEvent.click(clipRows(view.container)[1]?.querySelector("[data-playlist-remove]") as Element);
  assert.deepEqual(
    getNodeFlowPlaylistClips(fake.current, playlistId).map((clip) => clip.nodeId),
    ["clip-1", "clip-3"],
  );
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  assert.match(
    view.container.querySelector("[data-playlist-summary]")?.textContent ?? "",
    /2 clips/,
  );
  assert.equal(clipRows(view.container).length, 2);
});

test("splitting at the playhead produces two clips at the current time", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const view = renderEditor(fake.current, fake.editor, playlistId);
  const video = view.container.querySelector("[data-playlist-preview]") as HTMLVideoElement;
  Object.defineProperty(video, "currentTime", { configurable: true, value: 2.5 });
  fireEvent.click(view.container.querySelector("[data-playlist-split]") as Element);
  const clips = getNodeFlowPlaylistClips(fake.current, playlistId);
  assert.equal(clips.length, 4);
  assert.equal(clips[0]?.trimEnd, 2.5);
  assert.equal(clips[1]?.trimStart, 2.5);
  assert.equal(clips[1]?.trimEnd, 4);
});

test("the export button hands the built plan to the injected callback", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const plans: unknown[] = [];
  const view = renderEditor(fake.current, fake.editor, playlistId, {
    onExport: (plan: unknown) => plans.push(plan),
  });
  const exportButton = view.container.querySelector("[data-playlist-export]") as HTMLButtonElement;
  assert.equal(exportButton.disabled, false);
  fireEvent.click(exportButton);
  assert.equal(plans.length, 1);
  const plan = plans[0] as ReturnType<typeof buildNodeFlowPlaylistPlan>;
  assert.ok(plan);
  assert.equal(plan.shots.length, 3);
  assert.equal(plan.totalSeconds, 15);
  assert.equal(getNodeFlowPlaylistSummary(fake.current, playlistId).clipCount, 3);
  // Without an injection the export action stays disabled.
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  assert.equal(
    (view.container.querySelector("[data-playlist-export]") as HTMLButtonElement).disabled,
    true,
  );
});

test("locked editors disable clip edits, split and export", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const onExport = () => {};
  const view = renderEditor(fake.current, fake.editor, playlistId, {
    locked: true,
    onExport,
  });
  for (const selector of [
    "[data-playlist-move-up]",
    "[data-playlist-move-down]",
    "[data-playlist-remove]",
    "[data-playlist-split]",
    "[data-playlist-export]",
    "[data-playlist-clip-trim-start]",
    "[data-playlist-clip-trim-end]",
  ]) {
    assert.equal(
      (view.container.querySelector(selector) as HTMLButtonElement | HTMLInputElement).disabled,
      true,
      selector,
    );
  }
  assert.ok(view.container.querySelector("[data-playlist-locked]"));
});

test("an empty playlist shows the empty state and disables transport/export", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  let emptied = fake.current;
  for (let index = 0; index < 3; index += 1) {
    emptied = removeNodeFlowPlaylistClip(emptied, playlistId, 0);
  }
  const view = renderEditor(emptied, fake.editor, playlistId);
  assert.equal(screen.getByText(nodeFlowEn.playlist.empty).textContent, nodeFlowEn.playlist.empty);
  assert.equal(
    (view.container.querySelector("[data-playlist-play]") as HTMLButtonElement).disabled,
    true,
  );
  assert.equal(
    (view.container.querySelector("[data-playlist-export]") as HTMLButtonElement).disabled,
    true,
  );
});

test("closing the editor calls the close callback", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const view = renderEditor(fake.current, fake.editor, playlistId);
  fireEvent.click(view.container.querySelector("[data-playlist-close]") as Element);
  assert.deepEqual(closed, [1]);
});

test("dangling clips keep original indices, warn, block export and never misroute split", () => {
  const { document, playlistId } = playlistDocument();
  // Drop the middle source node while the playlist still references it.
  const withMissing: NodeFlowDocument = {
    ...document,
    nodes: document.nodes.filter((node) => node.id !== "clip-2"),
  };
  const fake = createFakeEditor(withMissing);
  const plans: unknown[] = [];
  const view = renderEditor(fake.current, fake.editor, playlistId, {
    onExport: (plan: unknown) => plans.push(plan),
  });
  assert.ok(view.container.querySelector("[data-playlist-missing]"));
  assert.equal(
    (view.container.querySelector("[data-playlist-export]") as HTMLButtonElement).disabled,
    true,
  );
  assert.deepEqual(
    clipRows(view.container).map((row) => row.getAttribute("data-playlist-clip-index")),
    ["0", "1", "2"],
  );
  assert.ok(view.container.querySelector("[data-playlist-missing-row]"));
  // Click the last visible row (original index 2 = clip-3), then split it at the playhead.
  fireEvent.click(
    view.container.querySelector(
      '[data-playlist-clip-index="2"] .nf-playlist-clip-button',
    ) as Element,
  );
  const video = view.container.querySelector("[data-playlist-preview]") as HTMLVideoElement;
  Object.defineProperty(video, "currentTime", { configurable: true, value: 2.5 });
  fireEvent.click(view.container.querySelector("[data-playlist-split]") as Element);
  const raw = fake.current.nodes.find((node) => node.id === playlistId)?.playlist?.clips ?? [];
  assert.deepEqual(
    raw.map((clip) => [clip.nodeId, clip.trimStart, clip.trimEnd]),
    [
      ["clip-1", 0, 4],
      ["clip-2", 0, 6],
      ["clip-3", 0, 2.5],
      ["clip-3", 2.5, 5],
    ],
  );
  assert.equal(plans.length, 0);
  // The warning's remove-missing action clears the dangling row and re-enables export.
  view.rerender(
    editorElement(fake.current, fake.editor, playlistId, {
      onExport: (plan: unknown) => plans.push(plan),
    }),
  );
  assert.ok(view.container.querySelector("[data-playlist-missing]"));
  fireEvent.click(view.container.querySelector("[data-playlist-remove-missing]") as Element);
  view.rerender(
    editorElement(fake.current, fake.editor, playlistId, {
      onExport: (plan: unknown) => plans.push(plan),
    }),
  );
  const cleaned = fake.current.nodes.find((node) => node.id === playlistId)?.playlist?.clips ?? [];
  assert.deepEqual(
    cleaned.map((clip) => [clip.nodeId, clip.trimStart, clip.trimEnd]),
    [
      ["clip-1", 0, 4],
      ["clip-3", 0, 2.5],
      ["clip-3", 2.5, 5],
    ],
  );
  assert.equal(view.container.querySelector("[data-playlist-missing]"), null);
  assert.equal(
    (view.container.querySelector("[data-playlist-export]") as HTMLButtonElement).disabled,
    false,
  );
});

test("missing rows render inline in raw playlist order", () => {
  const { document, playlistId } = playlistDocument();
  const withMissing: NodeFlowDocument = {
    ...document,
    nodes: document.nodes.filter((node) => node.id !== "clip-2"),
  };
  const fake = createFakeEditor(withMissing);
  const view = renderEditor(fake.current, fake.editor, playlistId);
  const rows = clipRows(view.container);
  assert.deepEqual(
    rows.map((row) => row.getAttribute("data-playlist-clip-index")),
    ["0", "1", "2"],
  );
  assert.equal(rows[0]?.getAttribute("data-playlist-missing-row"), null);
  assert.equal(rows[1]?.getAttribute("data-playlist-missing-row"), "true");
  assert.equal(rows[2]?.getAttribute("data-playlist-missing-row"), null);
  // The inline missing row keeps only its own remove action (no trim/preview controls).
  assert.equal(rows[1]?.querySelectorAll("[data-playlist-trim-range-start]").length, 0);
  assert.ok(rows[1]?.querySelector("[data-playlist-remove]"));
  fireEvent.click(rows[1]?.querySelector("[data-playlist-remove]") as Element);
  const clips = getNodeFlowPlaylistClips(fake.current, playlistId);
  assert.deepEqual(
    clips.map((clip) => [clip.index, clip.nodeId]),
    [
      [0, "clip-1"],
      [1, "clip-3"],
    ],
  );
});

test("add appends selected videos, dedupes existing clips and disables without selection", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const view = renderEditor(fake.current, fake.editor, playlistId);
  const addButton = () => view.container.querySelector("[data-playlist-add]") as HTMLButtonElement;
  assert.equal(addButton().disabled, true);
  assert.match(
    view.container.querySelector("[data-playlist-edit-status]")?.textContent ?? "",
    /Select video nodes/,
  );
  setSelection(fake, ["extra-1", "extra-2"]);
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  assert.equal(addButton().disabled, false);
  fireEvent.click(addButton());
  const clips = getNodeFlowPlaylistClips(fake.current, playlistId);
  assert.deepEqual(
    clips.map((clip) => clip.nodeId),
    ["clip-1", "clip-2", "clip-3", "extra-1", "extra-2"],
  );
  assert.deepEqual([clips[3]?.trimStart, clips[3]?.trimEnd], [0, 3]);
  assert.match(
    view.container.querySelector("[data-playlist-edit-status]")?.textContent ?? "",
    /Added 2 clips/,
  );
  // Already-present clips are skipped: two selected, only extras added once.
  setSelection(fake, ["extra-2", "clip-1"]);
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  assert.equal(addButton().disabled, true);
  setSelection(fake, ["clip-1", "clip-2", "clip-3", "extra-1", "extra-2"]);
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  assert.equal(addButton().disabled, true);
});

test("replace swaps a clip for the single selected video and disables for the same source", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const view = renderEditor(fake.current, fake.editor, playlistId);
  const replaceButtons = () =>
    [...view.container.querySelectorAll("[data-playlist-replace]")] as HTMLButtonElement[];
  setSelection(fake, ["extra-1"]);
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  assert.equal(replaceButtons()[0]?.disabled, false);
  fireEvent.click(replaceButtons()[0] as Element);
  const clips = getNodeFlowPlaylistClips(fake.current, playlistId);
  assert.equal(clips[0]?.nodeId, "extra-1");
  assert.deepEqual([clips[0]?.trimStart, clips[0]?.trimEnd], [0, 3]);
  assert.match(
    view.container.querySelector("[data-playlist-edit-status]")?.textContent ?? "",
    /Clip replaced/,
  );
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  // The row already using the selected source cannot be replaced with itself.
  assert.equal(replaceButtons()[0]?.disabled, true);
  setSelection(fake, ["extra-1", "extra-2"]);
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  assert.ok(replaceButtons().every((button) => button.disabled));
});

test("locate asks the host to focus the source node", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const located: string[] = [];
  const view = renderEditor(fake.current, fake.editor, playlistId, {
    onLocate: (nodeId: string) => located.push(nodeId),
  });
  fireEvent.click(view.container.querySelector("[data-playlist-locate]") as Element);
  assert.deepEqual(located, ["clip-1"]);
  const second = renderEditor(fake.current, fake.editor, playlistId);
  assert.equal(
    (second.container.querySelector("[data-playlist-locate]") as HTMLButtonElement).disabled,
    true,
  );
});

test("dual trim ranges commit and clamp start/end", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const view = renderEditor(fake.current, fake.editor, playlistId);
  const startRange = view.container.querySelector(
    "[data-playlist-trim-range-start]",
  ) as HTMLInputElement;
  const endRange = view.container.querySelector(
    "[data-playlist-trim-range-end]",
  ) as HTMLInputElement;
  assert.equal(startRange.max, "4");
  assert.equal(startRange.min, "0");
  assert.equal(startRange.step, "0.1");
  assert.equal(endRange.max, "4");
  fireEvent.change(startRange, { target: { value: "2.5" } });
  assert.equal(clipRecord(fake, playlistId, 0)?.trimStart, 2.5);
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  fireEvent.change(view.container.querySelector("[data-playlist-trim-range-end]") as Element, {
    target: { value: "3.5" },
  });
  assert.equal(clipRecord(fake, playlistId, 0)?.trimEnd, 3.5);
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  // An end at/below the start is rejected by the lib (same-document no-op)...
  fireEvent.change(view.container.querySelector("[data-playlist-trim-range-end]") as Element, {
    target: { value: "1" },
  });
  assert.equal(clipRecord(fake, playlistId, 0)?.trimEnd, 3.5);
  // ...while over-duration values clamp to the source duration.
  fireEvent.change(view.container.querySelector("[data-playlist-trim-range-end]") as Element, {
    target: { value: "99" },
  });
  assert.equal(clipRecord(fake, playlistId, 0)?.trimEnd, 4);
});

test("focused Q/E/C edit the playhead in three separate undo steps", () => {
  const { document, playlistId, fake, view, video } = renderEditorAtMidpoint();
  const control = screen.getByRole("button", { name: nodeFlowEn.playlist.split });
  control.focus();
  fireEvent.keyDown(control, { key: "q" });
  assert.equal(clipRecord(fake, playlistId, 0)?.trimStart, 2);
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  video.currentTime = 3.5;
  fireEvent.keyDown(control, { key: "e" });
  assert.equal(clipRecord(fake, playlistId, 0)?.trimEnd, 3.5);
  view.rerender(editorElement(fake.current, fake.editor, playlistId));
  video.currentTime = 2.75;
  fireEvent.keyDown(control, { key: "c" });
  const clips = getNodeFlowPlaylistClips(fake.current, playlistId);
  assert.equal(clips.length, 3);
  assert.equal(clips[0]?.trimEnd, 2.75);
  assert.equal(clips[1]?.trimStart, 2.75);
  assert.ok(view.container.querySelector("[data-playlist-shortcuts]"));
  assert.equal(fake.editor.commit.mock.callCount(), 3);
  let current = fake.current;
  for (const previous of [fake.commits[1], fake.commits[0], document]) {
    current = fake.history.undo(current);
    assert.deepEqual(current, previous);
  }
});

test("typing, IME, modifiers, repeated keys and locked panels leave shortcuts unhandled", () => {
  const { playlistId, fake, view } = renderEditorAtMidpoint();
  const control = screen.getByRole("button", { name: nodeFlowEn.playlist.collapse });
  control.focus();
  for (const flag of ["repeat", "metaKey", "altKey", "ctrlKey", "shiftKey", "isComposing"]) {
    assert.equal(fireEvent.keyDown(control, { key: "c", [flag]: true }), true, flag);
  }
  assert.equal(fireEvent.keyDown(control, { key: "c", keyCode: 229 }), true);
  control.addEventListener("keydown", (event) => event.preventDefault(), { once: true });
  fireEvent.keyDown(control, { key: "c" });
  const input = screen.getAllByRole("spinbutton")[0];
  act(() => input.focus());
  assert.equal(fireEvent.keyDown(input, { key: "e" }), true);
  act(() => control.focus());
  view.rerender(editorElement(fake.current, fake.editor, playlistId, { locked: true }));
  assert.equal(fireEvent.keyDown(control, { key: "c" }), true);
  assert.equal(fake.editor.commit.mock.callCount(), 0);
});

test("a focused collapse button only accepts shortcuts after expanding again", () => {
  const { playlistId, fake, view } = renderEditorAtMidpoint();
  const body = view.container.querySelector("[data-playlist-body]") as HTMLElement;
  const toggle = screen.getByRole("button", { name: nodeFlowEn.playlist.collapse });
  toggle.focus();
  fireEvent.click(toggle);
  assert.equal(body.hidden, true);
  assert.equal(fireEvent.keyDown(toggle, { key: "c" }), true);
  assert.equal(fake.editor.commit.mock.callCount(), 0);
  assert.equal(getNodeFlowPlaylistClips(fake.current, playlistId).length, 2);
  fireEvent.click(toggle);
  assert.equal(body.hidden, false);
  assert.equal(fireEvent.keyDown(toggle, { key: "c" }), false);
  assert.equal(fake.editor.commit.mock.callCount(), 1);
  assert.equal(getNodeFlowPlaylistClips(fake.current, playlistId).length, 3);
});

test("activating the focused playlist card opener hands keyboard control to the panel", () => {
  const { document, playlistId } = playlistDocument([4, 4]);
  const fake = createFakeEditor(document);
  render(
    <I18nextProvider i18n={i18n}>
      <NodeFlowPlaylistNodeCard
        document={document}
        node={document.nodes.find((node) => node.id === playlistId)!}
        onOpen={(id) => renderEditor(document, fake.editor, id)}
      />
    </I18nextProvider>,
  );
  const opener = screen.getByRole("button", { name: nodeFlowEn.playlist.open });
  opener.focus();
  fireEvent.click(opener, { detail: 0 });
  const panel = screen.getByRole("complementary");
  const focused = panel.ownerDocument.activeElement!;
  assert.ok(panel.contains(focused));
  panel.querySelector("video")!.currentTime = 2;
  fireEvent.keyDown(focused, { key: "c" });
  assert.equal(fake.editor.commit.mock.callCount(), 1);
  assert.equal(getNodeFlowPlaylistClips(fake.current, playlistId).length, 3);
});

test("canvas and portaled dialog focus leave the playlist untouched", () => {
  render(<button type="button">Canvas</button>);
  const dialog = (
    <dialog open>
      <button type="button">Confirm</button>
    </dialog>
  );
  const portal = render(createPortal(dialog, window.document.body));
  const confirm = screen.getByRole("button", { name: "Confirm" });
  confirm.focus();
  const { playlistId, fake } = renderEditorAtMidpoint();
  assert.ok(window.document.activeElement === confirm);
  const control = screen.getByRole("button", { name: nodeFlowEn.playlist.split });
  for (const outside of [confirm, screen.getByRole("button", { name: "Canvas" })]) {
    control.focus();
    outside.focus();
    assert.equal(fireEvent.keyDown(outside, { key: "c" }), true);
    assert.equal(fireEvent.keyDown(control, { key: "c" }), true);
  }
  portal.rerender(createPortal(dialog, screen.getByRole("complementary")));
  const nested = screen.getByRole("button", { name: "Confirm" });
  nested.focus();
  assert.equal(fireEvent.keyDown(nested, { key: "c" }), true);
  assert.equal(fake.editor.commit.mock.callCount(), 0);
  assert.equal(getNodeFlowPlaylistClips(fake.current, playlistId).length, 2);
});

test("export runs in download or canvas mode behind one in-flight guard", async () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const calls: Array<[unknown, string]> = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const view = renderEditor(fake.current, fake.editor, playlistId, {
    onExport: (plan: unknown, mode: string) => {
      calls.push([plan, mode]);
      return gate;
    },
  });
  const download = view.container.querySelector("[data-playlist-export]") as HTMLButtonElement;
  const canvas = () =>
    view.container.querySelector("[data-playlist-export-canvas]") as HTMLButtonElement;
  assert.equal(download.disabled, false);
  assert.equal(canvas().disabled, false);
  fireEvent.click(download);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.[1], "download");
  fireEvent.click(canvas());
  assert.equal(calls.length, 1);
  release();
  await act(async () => {});
  assert.equal(canvas().disabled, false);
  fireEvent.click(canvas());
  assert.equal(calls.length, 2);
  assert.equal(calls[1]?.[1], "canvas");
  const plan = calls[0]?.[0] as ReturnType<typeof buildNodeFlowPlaylistPlan>;
  assert.equal(plan?.shots.length, 3);
});

test("download originals passes the unique source media and disables without a callback", async () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const received: Array<Array<{ nodeId: string; title: string; url: string }>> = [];
  const view = renderEditor(fake.current, fake.editor, playlistId, {
    onDownloadOriginals: async (clips: Array<{ nodeId: string; title: string; url: string }>) => {
      received.push(clips);
    },
  });
  const button = view.container.querySelector(
    "[data-playlist-download-originals]",
  ) as HTMLButtonElement;
  assert.equal(button.disabled, false);
  await act(async () => {
    fireEvent.click(button);
  });
  assert.equal(received.length, 1);
  assert.deepEqual(
    received[0]?.map((clip) => clip.nodeId),
    ["clip-1", "clip-2", "clip-3"],
  );
  assert.deepEqual(
    received[0]?.map((clip) => clip.url),
    [`${CDN}/clip-1.mp4`, `${CDN}/clip-2.mp4`, `${CDN}/clip-3.mp4`],
  );
  // Duplicate clips download one copy of each source, in raw playlist order.
  const duplicateDocument = withDuplicateClip(document, playlistId);
  const duplicateFake = createFakeEditor(duplicateDocument);
  const duplicateView = renderEditor(duplicateFake.current, duplicateFake.editor, playlistId, {
    onDownloadOriginals: async (clips: Array<{ nodeId: string; title: string; url: string }>) => {
      received.push(clips);
    },
  });
  await act(async () => {
    fireEvent.click(
      duplicateView.container.querySelector("[data-playlist-download-originals]") as Element,
    );
  });
  assert.deepEqual(
    received[1]?.map((clip) => clip.nodeId),
    ["clip-1", "clip-2"],
  );
  const withoutCallback = renderEditor(fake.current, fake.editor, playlistId);
  assert.equal(
    (
      withoutCallback.container.querySelector(
        "[data-playlist-download-originals]",
      ) as HTMLButtonElement
    ).disabled,
    true,
  );
});

test("dragging a clip handle onto another row reorders the playlist", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const view = renderEditor(fake.current, fake.editor, playlistId);
  const rows = clipRows(view.container);
  fireEvent.dragStart(rows[0]?.querySelector("[data-playlist-drag]") as Element);
  fireEvent.dragOver(rows[2] as Element);
  fireEvent.drop(rows[2] as Element);
  const clips = getNodeFlowPlaylistClips(fake.current, playlistId);
  assert.deepEqual(
    clips.map((clip) => clip.nodeId),
    ["clip-2", "clip-3", "clip-1"],
  );
});

test("the preview mute toggle unmutes and re-mutes the video element", () => {
  const { document, playlistId } = playlistDocument();
  const fake = createFakeEditor(document);
  const view = renderEditor(fake.current, fake.editor, playlistId);
  const video = view.container.querySelector("[data-playlist-preview]") as HTMLVideoElement;
  assert.equal(video.muted, true);
  fireEvent.click(view.container.querySelector("[data-playlist-mute]") as Element);
  const updated = view.container.querySelector("[data-playlist-preview]") as HTMLVideoElement;
  assert.equal(updated.muted, false);
  assert.equal(
    view.container.querySelector("[data-playlist-mute]")?.getAttribute("aria-pressed"),
    "true",
  );
  fireEvent.click(view.container.querySelector("[data-playlist-mute]") as Element);
  assert.equal(
    (view.container.querySelector("[data-playlist-preview]") as HTMLVideoElement).muted,
    true,
  );
});
