import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import type { Subject } from "@repo/shared";
import { createNodeFlowDocument, type NodeFlowDocument, type NodeFlowNode } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { NodeFlowConsistency } = await import("./consistency");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const CDN = "https://img.berryon.art";

function videoNode(
  id: string,
  position: { x: number; y: number },
  options: {
    title?: string;
    prompt?: string;
    media?: NodeFlowNode["media"];
    duration?: number;
  } = {},
): NodeFlowNode {
  const node = createNodeFlowNode("video", position, {
    id,
    title: options.title ?? id,
    prompt: options.prompt ?? `Prompt ${id}`,
    video: {
      model: "veo-3.1-fast-generate-preview",
      mode: "text",
      duration: options.duration ?? 4,
      aspectRatio: "16:9",
    },
  });
  if (options.media) node.media = options.media;
  return node;
}

function media(id: string) {
  return { id, url: `${CDN}/${id}.mp4` };
}

/** shot-a → shot-b → shot-c; the first two carry source media so both pairs are chainable. */
function chainDocument(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(
    videoNode("shot-a", { x: 0, y: 0 }, { title: "Opening", media: media("a"), duration: 4 }),
    videoNode("shot-b", { x: 400, y: 0 }, { title: "Middle", media: media("b"), duration: 6 }),
    videoNode("shot-c", { x: 800, y: 0 }, { title: "Closing", prompt: "", duration: 5 }),
  );
  return document;
}

interface FakeEditorState {
  editor: unknown;
  added: NodeFlowNode[];
  commits: NodeFlowDocument[];
  current: NodeFlowDocument;
}

/** Minimal editor: addNode materializes nodes, commit applies the real pure document updates. */
function createFakeEditor(document: NodeFlowDocument): FakeEditorState {
  let current = document;
  const added: NodeFlowNode[] = [];
  const commits: NodeFlowDocument[] = [];
  const state: FakeEditorState = {
    added,
    commits,
    get current() {
      return current;
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    editor: undefined as any,
  };
  state.editor = {
    commit: (
      update: (document: NodeFlowDocument) => NodeFlowDocument,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ): boolean => {
      const next = update(current);
      if (next === current) return false;
      current = next;
      commits.push(next);
      return true;
    },
    addNode: (
      type: "image",
      position?: { x: number; y: number },
      _sourceIds?: string[],
      nodeMedia?: NodeFlowNode["media"],
      title?: string,
    ) => {
      const node = createNodeFlowNode(type, position ?? { x: 0, y: 0 }, {
        media: nodeMedia ?? undefined,
        title,
      });
      added.push(node);
      current = { ...current, nodes: [...current.nodes, node] };
      return node;
    },
    viewportCenter: () => ({ x: 120, y: 120 }),
  };
  return state;
}

function consistencyElement(
  document: NodeFlowDocument,
  editor: unknown,
  overrides: Record<string, unknown> = {},
) {
  return React.createElement(
    I18nextProvider,
    { i18n },
    React.createElement(NodeFlowConsistency, {
      document,
      editor,
      locked: false,
      ...overrides,
    } as never),
  );
}

function renderConsistency(
  document: NodeFlowDocument,
  editor: unknown,
  overrides: Record<string, unknown> = {},
) {
  return render(consistencyElement(document, editor, overrides));
}

function openPanel() {
  fireEvent.click(window.document.querySelector("[data-consistency-trigger]") as Element);
}

function shotRows(container: HTMLElement) {
  return [...container.querySelectorAll("[data-consistency-shot]")];
}

function imageSubject(): Subject {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Mira",
    description: "Lead character",
    refs: [
      { mediaId: "m-1", url: `${CDN}/mira-1.png`, mediaType: "image", width: 512, height: 512 },
      { mediaId: "m-2", url: `${CDN}/mira-2.png`, mediaType: "image" },
      { mediaId: "m-3", url: `${CDN}/mira-motion.mp4`, mediaType: "video" },
    ],
    createdAt: "2026-10-23T00:00:00.000Z",
    updatedAt: "2026-10-23T00:00:00.000Z",
  };
}

beforeEach(() => cleanup());
afterEach(() => cleanup());
after(() => dom.restore());

test("the report lists every timeline shot with counts and missing-prompt markers", () => {
  const fake = createFakeEditor(chainDocument());
  const { container } = renderConsistency(fake.current, fake.editor);
  openPanel();
  const report = container.querySelector("[data-consistency-report]");
  assert.ok(report);
  assert.equal(
    container.querySelector("[data-consistency-total]")?.getAttribute("data-consistency-total"),
    "3",
  );
  assert.equal(
    container.querySelector("[data-consistency-missing]")?.getAttribute("data-consistency-missing"),
    "1",
  );
  assert.equal(
    container
      .querySelector("[data-consistency-chainable]")
      ?.getAttribute("data-consistency-chainable"),
    "2",
  );
  const rows = shotRows(container);
  assert.equal(rows.length, 3);
  assert.match(rows[0]?.textContent ?? "", /Opening/);
  assert.match(rows[0]?.textContent ?? "", /4\.0s|4 takes|0 takes/);
  assert.equal(rows[2]?.getAttribute("data-consistency-missing-prompt"), "true");
  assert.match(rows[2]?.textContent ?? "", /Missing prompt/);
  assert.equal(rows[0]?.getAttribute("data-consistency-missing-prompt"), null);
});

test("the chain action is disabled without a chainable pair", () => {
  const document = createNodeFlowDocument();
  document.nodes.push(videoNode("shot-a", { x: 0, y: 0 }), videoNode("shot-b", { x: 400, y: 0 }));
  const fake = createFakeEditor(document);
  const { container } = renderConsistency(fake.current, fake.editor);
  openPanel();
  const chain = container.querySelector("[data-consistency-chain]") as HTMLButtonElement;
  assert.equal(chain.disabled, true);
  assert.equal(
    container
      .querySelector("[data-consistency-chainable]")
      ?.getAttribute("data-consistency-chainable"),
    "0",
  );
});

test("chaining captures a tail frame per pair and links first-frame edges", async () => {
  const fake = createFakeEditor(chainDocument());
  const calls: Array<{ nodeId: string; time: number }> = [];
  const insertTailFrame = async (node: NodeFlowNode, time: number) => {
    calls.push({ nodeId: node.id, time });
    const image = (fake.editor as { addNode: (...args: unknown[]) => NodeFlowNode }).addNode(
      "image",
      { x: 0, y: 0 },
      undefined,
      { id: `frame-${node.id}`, url: `${CDN}/frame-${node.id}.png` },
      "Tail frame",
    );
    return { nodeId: image.id };
  };
  const view = renderConsistency(fake.current, fake.editor, { insertTailFrame });
  openPanel();
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-consistency-chain]") as Element);
  });
  assert.deepEqual(calls, [
    { nodeId: "shot-a", time: 3.9 },
    { nodeId: "shot-b", time: 5.9 },
  ]);
  assert.match(
    view.container.querySelector("[data-consistency-chain-status]")?.textContent ?? "",
    /2 chained · 0 failed/,
  );
  view.rerender(consistencyElement(fake.current, fake.editor, { insertTailFrame }));
  const document = fake.current;
  assert.equal(document.nodes.filter((node) => node.type === "image").length, 2);
  assert.equal(
    document.nodes.find((node) => node.id === "shot-b")?.draft.video?.mode,
    "first-frame",
  );
  assert.ok(document.edges.some((edge) => edge.target === "shot-b"));
  assert.equal(document.edges.length, 2);
});

test("a failed pair does not abort the remaining chain and is counted", async () => {
  const fake = createFakeEditor(chainDocument());
  let calls = 0;
  const insertTailFrame = async (node: NodeFlowNode) => {
    calls += 1;
    if (calls === 2) throw new Error("capture failed");
    const image = (fake.editor as { addNode: (...args: unknown[]) => NodeFlowNode }).addNode(
      "image",
      { x: 0, y: 0 },
      undefined,
      { id: `frame-${node.id}`, url: `${CDN}/frame-${node.id}.png` },
      "Tail frame",
    );
    return { nodeId: image.id };
  };
  const view = renderConsistency(fake.current, fake.editor, { insertTailFrame });
  openPanel();
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-consistency-chain]") as Element);
  });
  assert.equal(calls, 2);
  assert.match(
    view.container.querySelector("[data-consistency-chain-status]")?.textContent ?? "",
    /1 chained · 1 failed/,
  );
  assert.equal(fake.current.edges.length, 1);
});

test("locked canvases disable the chain and subject actions", async () => {
  const fake = createFakeEditor(chainDocument());
  const subject = imageSubject();
  const view = renderConsistency(fake.current, fake.editor, {
    locked: true,
    loadSubjects: async () => [subject],
  });
  openPanel();
  await act(async () => {});
  assert.equal(
    (view.container.querySelector("[data-consistency-chain]") as HTMLButtonElement).disabled,
    true,
  );
  assert.equal(
    (view.container.querySelector("[data-consistency-apply-subject]") as HTMLButtonElement)
      .disabled,
    true,
  );
  assert.ok(view.container.querySelector("[data-consistency-locked]"));
});

test("subjects load, select, and bulk-apply image references to every shot", async () => {
  const fake = createFakeEditor(chainDocument());
  const subject = imageSubject();
  const view = renderConsistency(fake.current, fake.editor, {
    loadSubjects: async () => [subject],
  });
  openPanel();
  await act(async () => {});
  const subjects = view.container.querySelectorAll("[data-consistency-subject]");
  assert.equal(subjects.length, 1);
  assert.match(subjects[0]?.textContent ?? "", /Mira/);
  assert.match(subjects[0]?.textContent ?? "", /3 refs/);
  fireEvent.click(subjects[0] as Element);
  const apply = view.container.querySelector(
    "[data-consistency-apply-subject]",
  ) as HTMLButtonElement;
  assert.equal(apply.disabled, false);
  fireEvent.click(apply);
  // Two image refs become image nodes; each of the three shots gets the reference edges.
  assert.equal(fake.added.length, 2);
  assert.deepEqual(
    fake.added.map((node) => node.media?.id),
    ["m-1", "m-2"],
  );
  assert.equal(fake.commits.length, 3);
  for (const nodeId of ["shot-a", "shot-b", "shot-c"]) {
    assert.equal(
      fake.current.nodes.find((node) => node.id === nodeId)?.draft.video?.mode,
      "reference",
    );
    assert.equal(fake.current.edges.filter((edge) => edge.target === nodeId).length, 2, nodeId);
  }
  assert.match(
    view.container.querySelector("[data-consistency-subject-status]")?.textContent ?? "",
    /3 shots · 2 image nodes · 1 video refs skipped/,
  );
});

test("an empty subject library shows the empty state and disables apply", async () => {
  const fake = createFakeEditor(chainDocument());
  const view = renderConsistency(fake.current, fake.editor, { loadSubjects: async () => [] });
  openPanel();
  await act(async () => {});
  assert.equal(
    screen.getByText(nodeFlowEn.consistency.noSubjects).textContent,
    nodeFlowEn.consistency.noSubjects,
  );
  assert.equal(view.container.querySelectorAll("[data-consistency-subject]").length, 0);
  assert.equal(
    (view.container.querySelector("[data-consistency-apply-subject]") as HTMLButtonElement)
      .disabled,
    true,
  );
});

test("subject references keep frame-chained shots on their mode", async () => {
  const document = chainDocument();
  const chained: NodeFlowDocument = {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === "shot-c" && node.draft.video
        ? { ...node, draft: { ...node.draft, video: { ...node.draft.video, mode: "start-end" } } }
        : node,
    ),
  };
  const fake = createFakeEditor(chained);
  const view = renderConsistency(fake.current, fake.editor, {
    loadSubjects: async () => [imageSubject()],
  });
  openPanel();
  await act(async () => {});
  fireEvent.click(view.container.querySelector("[data-consistency-subject]") as Element);
  fireEvent.click(view.container.querySelector("[data-consistency-apply-subject]") as Element);
  assert.equal(fake.commits.length, 2);
  assert.equal(
    fake.current.nodes.find((node) => node.id === "shot-c")?.draft.video?.mode,
    "start-end",
  );
  assert.match(
    view.container.querySelector("[data-consistency-subject-status]")?.textContent ?? "",
    /1 frame-chained shots kept/,
  );
});
