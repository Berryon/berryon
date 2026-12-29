import assert from "node:assert/strict";
import test from "node:test";
import {
  attachFlowResults,
  buildNodeFlowSubmission,
  compactNodeFlowRun,
  createNodeFlowDocument,
  type FlowRunView,
  type NodeFlowDocument,
  type NodeFlowRunRecord,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow";
import { getNodeFlowNodeRect, settleNodeFlowLayout } from "./node-flow-placement";
import { type FlowRunBaseline, previewFlowRuns } from "./node-flow-run-preview";
import { rebaseFlowResults } from "./node-flow-save-retry";

const PROJECT = "11111111-1111-4111-8111-111111111111";
const MEDIA: Record<string, string> = {
  hero: "aaaaaaaa-0000-4000-8000-000000000001",
  "shot-1": "aaaaaaaa-0000-4000-8000-000000000002",
  "shot-2": "aaaaaaaa-0000-4000-8000-000000000003",
  clip: "aaaaaaaa-0000-4000-8000-000000000004",
};
const video = {
  model: "muse-video-2",
  mode: "first-frame",
  duration: 5,
  aspectRatio: "9:16",
  resolution: "720p",
} as const;

function film(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes = [
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "hero", prompt: "A barista" }),
    createNodeFlowNode("image", { x: 370, y: 0 }, { id: "shot-1", prompt: "Pouring milk" }),
    createNodeFlowNode("image", { x: 370, y: 340 }, { id: "shot-2", prompt: "A smile" }),
    createNodeFlowNode("video", { x: 740, y: 0 }, { id: "clip", prompt: "Slow push in", video }),
  ];
  document.edges = [
    { id: "e1", source: "hero", target: "shot-1" },
    { id: "e2", source: "hero", target: "shot-2" },
    { id: "e3", source: "shot-1", target: "clip" },
  ];
  return document;
}

function serverRun(
  snapshot: NodeFlowDocument,
  phases: Record<string, FlowRunView["steps"][number]["phase"]>,
  run: Partial<FlowRunView> = {},
): FlowRunView {
  let graph = snapshot;
  const steps = Object.entries(phases).map(([nodeId, phase], index) => {
    let receipt: NodeFlowRunRecord | null = null;
    if (phase === "succeeded" || phase === "failed") {
      const id = `00000000-0000-4000-8000-00000000000${index}`;
      const kind = nodeId === "clip" ? ("video" as const) : ("image" as const);
      receipt = compactNodeFlowRun({
        ...buildNodeFlowSubmission(graph, nodeId, PROJECT, id),
        taskId: id,
        status: phase,
        stateVersion: 2,
        results:
          phase === "succeeded"
            ? [
                {
                  mediaId: MEDIA[nodeId]!,
                  mediaType: kind,
                  url: `https://img.berryon.ai/${nodeId}`,
                  width: 720,
                  height: 1280,
                },
              ]
            : [],
        ...(phase === "failed" && { errorCode: "provider_content_policy" }),
      });
      graph = attachFlowResults(graph, [receipt]);
    }
    return { nodeId, phase, receipt, attached: false, errorCode: null, charged: null, reserved: 0 };
  });
  return {
    id: "run",
    sequence: 1,
    approvalId: "approval",
    groupId: "agent",
    status: "active",
    reason: null,
    total: 1,
    version: 1,
    projectedRevision: null,
    ...run,
    steps: steps.map((step) => ({ ...step, attached: !!step.receipt && !!run.status })),
  };
}
const seen = (document: NodeFlowDocument, watched = true) =>
  new Map<string, FlowRunBaseline>([["run", { document, watched }]]);
const media = (document: NodeFlowDocument) =>
  Object.fromEntries(document.nodes.map((node) => [node.id, node.media?.id]));
const edit = (document: NodeFlowDocument, id: string, prompt: string): NodeFlowDocument => ({
  ...document,
  nodes: document.nodes.map((node) =>
    node.id === id ? { ...node, draft: { ...node.draft, prompt } } : node,
  ),
});
const midRun = {
  hero: "succeeded",
  "shot-1": "succeeded",
  "shot-2": "admitted",
  clip: "waiting",
} as const;

test("a canvas opened in the middle of a run shows its finished steps without overlap", () => {
  const document = film();
  const stored = JSON.stringify(document);
  const preview = previewFlowRuns(document, [serverRun(document, midRun)], seen(document, false));
  assert.deepEqual(media(preview.document), {
    hero: MEDIA.hero,
    "shot-1": MEDIA["shot-1"],
    "shot-2": undefined,
    clip: undefined,
  });
  assert.equal(JSON.stringify(document), stored);
  const [, first, second] = preview.document.nodes.map(getNodeFlowNodeRect);
  assert.deepEqual([first!.width, first!.height], [250, 444]);
  assert.equal(second!.y, 534);
});

test("the end of the run changes nothing on screen", () => {
  const document = film();
  const phases = { ...midRun, "shot-2": "succeeded", clip: "succeeded" } as const;
  const preview = previewFlowRuns(document, [serverRun(document, phases)], seen(document));
  const finished = serverRun(document, phases, { status: "completed", projectedRevision: 1 });
  const waiting = previewFlowRuns(document, [finished], seen(document));
  assert.deepEqual(waiting.document, preview.document);
  const remote = nodeFlowDocumentSchema.parse({
    ...attachFlowResults(
      document,
      finished.steps.map((step) => step.receipt!),
    ),
    revision: 1,
  });
  const merged = rebaseFlowResults(document, document, remote, [finished]);
  assert.ok(merged);
  const arrived = settleNodeFlowLayout(document, merged);
  assert.deepEqual(arrived.nodes, preview.document.nodes);
  assert.equal(previewFlowRuns(arrived, [finished], seen(document)).document, arrived);
});

test("a node the user changed keeps their version, and so does what it feeds", () => {
  const document = film();
  const run = serverRun(document, { ...midRun, "shot-2": "succeeded", clip: "succeeded" });
  const changed = edit(document, "shot-1", "Something else");
  for (const baseline of [seen(document), seen(changed, false)]) {
    const preview = previewFlowRuns(changed, [run], baseline);
    assert.equal(preview.changedNodeIds.has("shot-1"), true);
    assert.equal(media(preview.document)["shot-1"], undefined);
    assert.equal(media(preview.document).hero, MEDIA.hero);
    assert.equal(media(preview.document)["shot-2"], MEDIA["shot-2"]);
  }
  const watched = previewFlowRuns(changed, [run], seen(document));
  assert.equal(media(watched.document).clip, undefined);
});

test("after a reopen an earlier take stays, because a change to it could not be seen", () => {
  const document = film();
  document.nodes[0]!.media = { id: "own", url: "https://img.berryon.ai/own" };
  const run = serverRun(document, { hero: "succeeded" });
  assert.equal(media(previewFlowRuns(document, [run], seen(document)).document).hero, MEDIA.hero);
  const reopened = previewFlowRuns(document, [run], seen(document, false));
  assert.equal(media(reopened.document).hero, "own");
});

test("a failed step carries its reason and leaves the finished ones visible", () => {
  const document = film();
  const run = serverRun(document, {
    hero: "succeeded",
    "shot-1": "failed",
    "shot-2": "succeeded",
    clip: "blocked",
  });
  const { document: preview } = previewFlowRuns(document, [run], seen(document));
  assert.equal(
    preview.runs.find((item) => item.nodeId === "shot-1")?.errorCode,
    "provider_content_policy",
  );
  assert.deepEqual(media(preview), {
    hero: MEDIA.hero,
    "shot-1": undefined,
    "shot-2": MEDIA["shot-2"],
    clip: undefined,
  });
});

test("runs that ended without writing anything leave the document alone", () => {
  const document = film();
  const review = serverRun(document, midRun, { status: "review", projectedRevision: null });
  assert.equal(previewFlowRuns(document, [review], seen(document)).document, document);
  assert.equal(
    previewFlowRuns(document, [serverRun(document, midRun)], new Map()).document,
    document,
  );
});

test("preview and rebase preserve a local cut made while a voice is rendering", () => {
  const base = film();
  base.nodes.push(createNodeFlowNode("audio", { x: 0, y: 600 }, { id: "voice" }));
  base.timeline = {
    shots: [{ nodeId: "clip", trimEnd: 1, voiceoverNodeId: "voice" }],
    transition: "cut",
  };
  const local = structuredClone(base);
  local.timeline!.shots[0].trimEnd = 0.5;
  const receipt = {
    kind: "audio" as const,
    nodeId: "voice",
    media: { id: "new", url: "https://cdn.test/voice.mp3", duration: 3 },
  };
  const run = serverRun(base, {});
  run.steps = [
    {
      nodeId: "voice",
      receipt,
      phase: "succeeded",
      attached: true,
      charged: 1,
      reserved: 0,
      errorCode: null,
    },
  ];
  const preview = previewFlowRuns(local, [run], seen(base));
  assert.equal(preview.document.timeline?.shots[0].trimEnd, 0.5);
  const remote = { ...attachFlowResults(base, [receipt]), revision: 1 };
  assert.equal(remote.timeline?.shots[0].trimEnd, 3.35);
  const merged = rebaseFlowResults(base, local, remote, [
    { ...run, status: "completed", projectedRevision: 1 },
  ]);
  assert.equal(merged?.timeline?.shots[0].trimEnd, 0.5);
  assert.equal(merged?.nodes.at(-1)?.media?.id, "new");
});
