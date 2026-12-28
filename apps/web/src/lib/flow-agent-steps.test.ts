import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, type FlowRunView, type NodeFlowDocument } from "@repo/shared";
import {
  flowAgentDockPadding,
  flowAgentFailures,
  flowAgentFocus,
  flowAgentItem,
  flowAgentLabels,
  flowAgentReportItems,
  flowAgentServerItems,
  flowAgentUncharged,
  groupFlowAgentItems,
} from "./flow-agent-steps";
import { createNodeFlowNode } from "./node-flow";

function film(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  const add = (type: "image" | "video", id: string, url?: string) => {
    const node = createNodeFlowNode(type, { x: 0, y: 0 }, { id, title: `Title ${id}` });
    document.nodes.push(url ? { ...node, media: { id, url } } : node);
  };
  add("image", "hero", "https://cdn.test/hero");
  add("image", "frame", "https://cdn.test/frame");
  add("video", "clip");
  add("image", "poster");
  for (const [source, target] of [
    ["hero", "frame"],
    ["frame", "clip"],
  ])
    document.edges.push({ id: `${source}-${target}`, source, target } as never);
  return document;
}

const server = (steps: object[]) => ({ id: "run", steps }) as unknown as FlowRunView;

test("items are grouped the way a film is made, whatever order they were requested in", () => {
  const document = film();
  const items = ["clip", "poster", "frame", "hero"].map((id) =>
    flowAgentItem(document, id, "pending"),
  );
  assert.deepEqual(
    groupFlowAgentItems(document, items).map(({ kind, items }) => [kind, items[0]?.nodeId]),
    [
      ["reference", "hero"],
      ["keyframe", "frame"],
      ["image", "poster"],
      ["video", "clip"],
    ],
  );
});

test("a pending clip previews its keyframe and never an old result as if it were new", () => {
  const document = film();
  assert.equal(flowAgentItem(document, "clip", "pending").reference, "https://cdn.test/frame");
  assert.equal(flowAgentItem(document, "frame", "pending").result, null);
  assert.equal(flowAgentItem(document, "frame", "done").result, "https://cdn.test/frame");
});

test("server results show before they reach the canvas and outlive a deleted node", () => {
  const items = flowAgentServerItems(film(), {
    ...server([
      {
        nodeId: "clip",
        phase: "succeeded",
        receipt: { results: [{ url: "https://cdn.test/clip" }] },
      },
      { nodeId: "gone", phase: "blocked", receipt: null },
    ]),
    agent: { titles: { gone: "Deleted shot" }, continued: false },
  });
  assert.deepEqual(
    items.map(({ title, state, result }) => [title, state, result]),
    [
      ["Title clip", "done", "https://cdn.test/clip"],
      ["Deleted shot", "skipped", null],
    ],
  );
  assert.equal(
    flowAgentReportItems(film(), [{ nodeId: "clip", title: "Clip", result: "failed" }])[0]?.state,
    "failed",
  );
});

test("failures are grouped by cause and say not charged only when that is known", () => {
  const document = film();
  const nodes = [
    { nodeId: "clip", title: "Shot 1", result: "failed" as const, error: "PROVIDER_TIMEOUT" },
    { nodeId: "poster", title: "Shot 2", result: "failed" as const, error: "PROVIDER_TIMEOUT" },
    { nodeId: "frame", title: "Shot 3", result: "failed" as const, error: "The upload expired" },
    { nodeId: "hero", title: "Shot 4", result: "succeeded" as const },
  ];
  assert.deepEqual(flowAgentFailures(document, nodes), [
    { titles: ["Shot 1", "Shot 2"], code: "PROVIDER_TIMEOUT", text: null },
    { titles: ["Shot 3"], code: null, text: "The upload expired" },
  ]);
  assert.equal(flowAgentUncharged(document, nodes), false);
  const charges = (charged: number | null) =>
    server(["clip", "poster", "frame"].map((nodeId) => ({ nodeId, charged })));
  assert.equal(flowAgentUncharged(document, nodes, charges(0)), true);
  assert.equal(flowAgentUncharged(document, nodes, charges(null)), false);
  assert.equal(flowAgentUncharged(document, nodes, charges(5)), false);
});

test("focused nodes land beside the docked panel, or anywhere when it covers the screen", () => {
  assert.equal(flowAgentDockPadding("left", 400, 1440).left, "460px");
  assert.equal(flowAgentDockPadding("right", 400, 1440).right, "460px");
  assert.equal(flowAgentDockPadding("left", 390, 390).left, "60px");
});

test("a finished item without a result reads as not generated", () => {
  assert.equal(flowAgentItem(film(), "clip", "done").state, "skipped");
  assert.equal(flowAgentItem(film(), "hero", "done").state, "done");
});

test("a located node is centred in the area the panels leave free", () => {
  const node = { x: 1000, y: 200, width: 300, height: 400 };
  const view = { width: 1440, height: 900, zoom: 1 };
  const covered = { left: 400, right: 0, top: 60, bottom: 80 };
  const target = flowAgentFocus(node, view, covered);
  const screenX = (node.x + node.width / 2 - target.x) * target.zoom + view.width / 2;
  const screenY = (node.y + node.height / 2 - target.y) * target.zoom + view.height / 2;
  assert.equal(Math.round(screenX), 920);
  assert.equal(Math.round(screenY), 440);
  assert.ok(flowAgentFocus({ ...node, height: 4000 }, view, covered).zoom < 0.2);
  assert.equal(flowAgentFocus(node, { ...view, zoom: 0.1 }, covered).zoom, 0.5);
});

test("long names keep the part that tells items apart", () => {
  const label = (...titles: string[]) => {
    const items = titles.map((title) => ({ ...flowAgentItem(film(), "x", "queued"), title }));
    return items.map((item) => flowAgentLabels(items, 24).get(item));
  };
  assert.deepEqual(label("镜头1 首帧", "Shot 2"), ["镜头1 首帧", "Shot 2"]);
  const long = label(
    "镜头1 首帧：红围巾咖啡师在清晨的小店里准备开店",
    "镜头2 首帧：红围巾咖啡师在清晨的小店里打奶泡",
  );
  assert.ok(long.every((text) => text && text.length <= 24 && text.includes("…")));
  assert.match(long[0]!, /^镜头1.*准备开店$/);
  assert.match(long[1]!, /^镜头2.*打奶泡$/);
  const middle = label(
    "A slow vertical coffee film, morning, final version",
    "A slow vertical coffee film, evening, final version",
  );
  assert.equal(new Set(middle).size, 2);
  assert.match(middle[0]!, /morning/);
});
