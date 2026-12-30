import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type FlowShotsResponse,
  getNodeFlowReferences,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
  planNodeFlowGroupExecution,
  projectNodeFlowPrompt,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow";
import { copyNodeFlowSelection, removeNodeFlowSelectionPruned } from "./node-flow-editor-actions";
import {
  addCast,
  addShot,
  createShotTable,
  emptyShotTable,
  groupShotStage,
  moveShot,
  nextShotStage,
  pendingShotNodes,
  placeShotTable,
  readShotTable,
  removeCast,
  removeShot,
  type ShotTitles,
  setShotFormat,
  setShotTable,
  unvoicedShots,
  updateCast,
  updateShot,
} from "./node-flow-shots";
import { syncNodeFlowVideoEdges } from "./node-flow-video-settings";

const TABLE = "script";
const titles: ShotTitles = {
  image: (number) => `Shot ${number} picture`,
  video: (number) => `Shot ${number}`,
  imageGroup: "Pictures",
  videoGroup: "Clips",
  castSheet: "Full body, plain background.",
  castReference: "Reference pictures, keep face and clothes:",
  stillMotion: "Slow, natural movement.",
  silence: "Nobody speaks.",
  speech: (speaker, line) => `${speaker} says: "${line}"`,
};
const response: FlowShotsResponse = {
  cast: [
    { name: "Lin", look: "22, short black hair, green apron" },
    { name: "Zhou", look: "60, grey jacket" },
  ],
  shots: [
    {
      scene: "Lin naps at the counter",
      motion: "Slow push in",
      line: "",
      speaker: "",
      seconds: 4,
      cast: ["Lin"],
    },
    {
      scene: "Zhou comes in",
      motion: "He shakes off the rain",
      line: "Anything hot left?",
      speaker: "Zhou",
      seconds: 5,
      cast: ["Zhou", "Nobody"],
    },
    {
      scene: "Lin hands Zhou a bun",
      motion: "Camera drops to the hands",
      line: "The last one.",
      speaker: "",
      seconds: 6,
      cast: ["Lin", "Zhou"],
    },
  ],
};

function ids() {
  let next = 0;
  return () => `id-${++next}`;
}

function draftTable(): { document: NodeFlowDocument; createId: () => string } {
  const createId = ids();
  const node = createNodeFlowNode("text", { x: 0, y: 0 }, { id: TABLE, text: "INT. SHOP" });
  const document = { ...createNodeFlowDocument(), nodes: [node] };
  const table = createShotTable(
    response,
    { aspectRatio: "9:16", videoModel: "muse-video-2" },
    createId,
  );
  return { document: setShotTable(document, TABLE, table), createId };
}

function placed() {
  const { document, createId } = draftTable();
  const result = placeShotTable(document, TABLE, { titles, createId });
  assert.ok(!("error" in result));
  return { ...result, createId };
}

const view = (document: NodeFlowDocument) => {
  const read = readShotTable(document, TABLE);
  assert.ok(read);
  return read;
};
const valid = (document: NodeFlowDocument) => {
  const parsed = nodeFlowDocumentSchema.safeParse(document);
  assert.ok(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues));
};
const node = (document: NodeFlowDocument, id: string | undefined) => {
  const found = document.nodes.find((item) => item.id === id);
  assert.ok(found);
  return found;
};
const finish = (document: NodeFlowDocument, nodeIds: readonly (string | undefined)[]) => ({
  ...document,
  nodes: document.nodes.map((item) =>
    nodeIds.includes(item.id)
      ? {
          ...item,
          media: { id: `media-${item.id}`, url: `https://img.berryon.ai/${item.id}.png` },
        }
      : item,
  ),
});

test("a breakdown becomes a table that knows its cast and ignores unknown names", () => {
  const { document } = draftTable();
  valid(document);
  const { cast, shots, missing, seconds } = view(document);
  assert.deepEqual(
    shots.map((shot) => shot.castIds.map((id) => cast.find((item) => item.id === id)?.name)),
    [["Lin"], ["Zhou"], ["Lin", "Zhou"]],
  );
  assert.equal(missing, 3);
  assert.equal(seconds, 15);
  assert.equal(nextShotStage(document, view(document)), "place");
});

test("placing builds linked pictures and clips, the film order and two groups", () => {
  const { document, nodeIds } = placed();
  valid(document);
  assert.equal(nodeIds.length, 2 + 3 + 3);
  const { cast, shots, missing } = view(document);
  assert.equal(missing, 0);
  assert.deepEqual(
    document.groups?.map((group) => [group.title, group.nodeIds.length]),
    [
      ["Pictures", 5],
      ["Clips", 3],
    ],
  );
  assert.deepEqual(
    document.timeline?.shots.map(({ nodeId, narration }) => [nodeId, narration]),
    shots.map((shot) => [shot.videoNodeId, shot.line || undefined]),
  );
  const third = shots[2];
  assert.ok(third);
  assert.equal(node(document, third.imageNodeId).title, "Shot 3 picture");
  assert.deepEqual(
    getNodeFlowReferences(document, third.imageNodeId as string).map(({ title }) => title),
    ["Lin", "Zhou"],
  );
  const drawn = finish(
    document,
    cast.map((item) => item.nodeId),
  );
  const { prompt, referenceImages } = projectNodeFlowPrompt(
    node(drawn, third.imageNodeId).draft,
    getNodeFlowReferences(drawn, third.imageNodeId as string),
  );
  assert.equal(
    prompt,
    "Lin hands Zhou a bun\n\nReference pictures, keep face and clothes: Lin {{Image 1}}, Zhou {{Image 2}}",
  );
  assert.equal(referenceImages.length, 2);
  const rects = document.nodes.map((item) => `${item.position.x}:${item.position.y}`);
  assert.equal(new Set(rects).size, rects.length);
});

test("clips take the format and length of the table and start from their picture", () => {
  const { document: before } = draftTable();
  const { document: after } = placed();
  const document = syncNodeFlowVideoEdges(before, after);
  const { shots } = view(document);
  const ready = finish(
    document,
    shots.map((shot) => shot.imageNodeId),
  );
  const video = node(ready, shots[2]?.videoNodeId).draft.video;
  assert.equal(video?.model, "muse-video-2");
  assert.equal(video?.aspectRatio, "9:16");
  assert.equal(video?.duration, 6);
  assert.equal(video?.mode, "first-frame");
  const group = groupShotStage(ready, view(ready), "video", "Clips").groupId;
  assert.ok(group);
  const plan = planNodeFlowGroupExecution(ready, group, { billingEnabled: true });
  assert.deepEqual(plan?.reasons, []);
  assert.equal(plan?.canRun, true);
  assert.ok((plan?.totalMicroUsd ?? 0) > 0);
});

test("a placed row and its nodes are one thing: edits show up on both sides", () => {
  const { document, createId } = placed();
  const [, second] = view(document).shots;
  assert.ok(second);
  let next = updateShot(
    document,
    TABLE,
    second.id,
    { scene: "Zhou waits\n\noutside", motion: "He waves", line: "Still open?", seconds: 8 },
    titles,
    createId,
  );
  valid(next);
  const image = node(next, second.imageNodeId);
  assert.match(image.draft.prompt, /^Zhou waits\noutside\n\nReference pictures/);
  assert.equal(image.draft.promptParts?.filter((part) => part.type === "reference").length, 1);
  assert.equal(node(next, second.videoNodeId).draft.prompt, 'He waves\n\nZhou says: "Still open?"');
  assert.equal(node(next, second.videoNodeId).draft.video?.duration, 8);
  assert.equal(next.timeline?.shots[1]?.narration, "Still open?");

  next = {
    ...next,
    nodes: next.nodes.map((item) =>
      item.id === second.videoNodeId
        ? { ...item, draft: { ...item.draft, prompt: "He runs away" } }
        : item,
    ),
  };
  assert.equal(view(next).shots[1]?.motion, "He runs away");
  assert.equal(
    updateShot(next, TABLE, second.id, { line: "" }, titles).timeline?.shots[1]?.narration,
    undefined,
  );
});

test("changing who is in a shot rewires its picture", () => {
  const { document, createId } = placed();
  const { cast, shots } = view(document);
  const [first] = shots;
  assert.ok(first && cast[1]);
  const both = updateShot(
    document,
    TABLE,
    first.id,
    { castIds: cast.map((item) => item.id) },
    titles,
    createId,
  );
  valid(both);
  assert.equal(getNodeFlowReferences(both, first.imageNodeId as string).length, 2);
  const nobody = updateShot(both, TABLE, first.id, { castIds: [] }, titles, createId);
  assert.equal(getNodeFlowReferences(nobody, first.imageNodeId as string).length, 0);
  assert.equal(node(nobody, first.imageNodeId).draft.prompt, "Lin naps at the counter");
  assert.deepEqual(view(nobody).shots[0]?.castIds, []);
});

test("moving a row reorders the film and renames only untouched titles", () => {
  const { document } = placed();
  const before = view(document).shots;
  const renamed = {
    ...document,
    nodes: document.nodes.map((item) =>
      item.id === before[0]?.videoNodeId ? { ...item, title: "Opening" } : item,
    ),
  };
  const moved = moveShot(renamed, TABLE, 0, 2, titles);
  valid(moved);
  assert.deepEqual(
    moved.timeline?.shots.map((shot) => shot.nodeId),
    [before[1], before[2], before[0]].map((shot) => shot?.videoNodeId),
  );
  assert.equal(node(moved, before[0]?.videoNodeId).title, "Opening");
  assert.equal(node(moved, before[0]?.imageNodeId).title, "Shot 3 picture");
  assert.equal(node(moved, before[1]?.videoNodeId).title, "Shot 1");
});

test("a row added later joins the same groups and its place in the film", () => {
  const { document, createId } = placed();
  const added = addShot(document, TABLE, 1, titles, createId);
  assert.equal(view(added).missing, 1);
  const row = view(added).shots[1];
  const written = updateShot(added, TABLE, row?.id as string, { scene: "Rain on glass" }, titles);
  const result = placeShotTable(written, TABLE, { titles, createId });
  assert.ok(!("error" in result));
  valid(result.document);
  assert.equal(result.nodeIds.length, 2);
  assert.deepEqual(
    result.document.groups?.map((group) => group.nodeIds.length),
    [6, 4],
  );
  assert.deepEqual(
    result.document.timeline?.shots.map((shot) => shot.nodeId),
    view(result.document).shots.map((shot) => shot.videoNodeId),
  );
  assert.deepEqual(placeShotTable(result.document, TABLE, { titles }), { error: "nothing" });
});

test("removing a row deletes empty nodes but never finished media", () => {
  const { document } = placed();
  const [first, second] = view(document).shots;
  const ready = finish(document, [first?.imageNodeId]);
  const next = removeShot(ready, TABLE, first?.id as string, titles);
  valid(next);
  assert.ok(next.nodes.some((item) => item.id === first?.imageNodeId));
  assert.ok(!next.nodes.some((item) => item.id === first?.videoNodeId));
  assert.equal(next.timeline?.shots.length, 2);
  assert.equal(node(next, second?.videoNodeId).title, "Shot 1");
});

test("a deleted node sends its row back to waiting with the words kept", () => {
  const { document } = placed();
  const [first] = view(document).shots;
  const lost = {
    ...document,
    nodes: document.nodes.filter((item) => item.id !== first?.imageNodeId),
    edges: document.edges.filter(
      (edge) => edge.source !== first?.imageNodeId && edge.target !== first?.imageNodeId,
    ),
  };
  assert.equal(view(lost).missing, 1);
  assert.equal(view(lost).shots[0]?.scene, "Lin naps at the counter");
});

test("the cast can be renamed, described, swapped for a photo and removed", () => {
  const { document, createId } = placed();
  const [lin] = view(document).cast;
  assert.ok(lin);
  const photo = createNodeFlowNode(
    "image",
    { x: 0, y: 2_000 },
    { id: "photo", media: { id: "p", url: "https://img.berryon.ai/p.png" } },
  );
  let next = updateCast(
    document,
    TABLE,
    lin.id,
    { name: "May", look: "Red coat" },
    titles,
    createId,
  );
  assert.equal(node(next, lin.nodeId).title, "May");
  assert.equal(node(next, lin.nodeId).draft.prompt, "Red coat\n\nFull body, plain background.");
  assert.match(node(next, view(next).shots[0]?.imageNodeId).draft.prompt, /May \{\{Image 1\}\}/);
  next = { ...next, nodes: [...next.nodes, photo] };
  next = updateCast(next, TABLE, lin.id, { nodeId: "photo" }, titles, createId);
  valid(next);
  assert.deepEqual(
    getNodeFlowReferences(next, view(next).shots[0]?.imageNodeId as string).map(
      ({ nodeId }) => nodeId,
    ),
    ["photo"],
  );
  next = removeCast(next, TABLE, lin.id, titles);
  valid(next);
  assert.deepEqual(view(next).shots[0]?.castIds, []);
  assert.ok(next.nodes.some((item) => item.id === "photo"));
  assert.equal(addCast(next, TABLE, "Cat", createId).nodes[0]?.shots?.cast.length, 2);
});

test("a format change reaches every node that is not running", () => {
  const { document } = placed();
  const next = setShotFormat(document, TABLE, { aspectRatio: "16:9" }, titles);
  valid(next);
  for (const shot of view(next).shots) {
    assert.equal(node(next, shot.imageNodeId).draft.image?.aspectRatio, "16:9");
    assert.equal(node(next, shot.videoNodeId).draft.video?.aspectRatio, "16:9");
  }
});

test("the next step follows what is finished", () => {
  const { document } = placed();
  const { cast, shots } = view(document);
  assert.equal(nextShotStage(document, view(document)), "image");
  let next = finish(document, [
    ...cast.map((item) => item.nodeId),
    ...shots.map((shot) => shot.imageNodeId),
  ]);
  assert.equal(nextShotStage(next, view(next)), "video");
  next = finish(
    next,
    shots.map((shot) => shot.videoNodeId),
  );
  assert.equal(nextShotStage(next, view(next)), "voice");
  assert.deepEqual(
    unvoicedShots(next, view(next)).map(({ text }) => text),
    ["The last one."],
  );
});

test("a line is spoken in the clip by its character, and by the narrator otherwise", () => {
  const { document } = placed();
  const [first, second, third] = view(document).shots;
  const promptOf = (from: NodeFlowDocument, id: string | undefined) => node(from, id).draft.prompt;
  assert.equal(promptOf(document, first?.videoNodeId), "Slow push in\n\nNobody speaks.");
  assert.match(promptOf(document, second?.videoNodeId), /\n\nZhou says: "Anything hot left\?"$/);
  const silent = "Camera drops to the hands\n\nNobody speaks.";
  assert.equal(promptOf(document, third?.videoNodeId), silent);

  const spoken = updateShot(document, TABLE, third?.id as string, { speaker: "Lin" }, titles);
  assert.match(promptOf(spoken, third?.videoNodeId), /\n\nLin says: "The last one\."$/);
  const lin = view(spoken).cast[0]?.id as string;
  const renamed = updateCast(spoken, TABLE, lin, { name: "May" }, titles);
  assert.equal(
    promptOf(renamed, third?.videoNodeId),
    'Camera drops to the hands\n\nMay says: "The last one."',
  );
  const quiet = updateShot(renamed, TABLE, third?.id as string, { line: "" }, titles);
  assert.equal(promptOf(quiet, third?.videoNodeId), silent);

  const silentModel = setShotFormat(document, TABLE, { videoModel: "kling-v3-pro" }, titles);
  assert.equal(promptOf(silentModel, second?.videoNodeId), "He shakes off the rain");
  assert.equal(unvoicedShots(silentModel, view(silentModel)).length, 2);
  valid(silentModel);
});

test("a full canvas refuses the whole table instead of placing part of it", () => {
  const { document } = draftTable();
  const crowd = Array.from({ length: 195 }, (_, index) =>
    createNodeFlowNode("text", { x: index * 400, y: 9_000 }, { id: `n${index}` }),
  );
  const full = { ...document, nodes: [...document.nodes, ...crowd] };
  assert.deepEqual(placeShotTable(full, TABLE, { titles }), { error: "full" });
});

test("an empty table starts with one row and keeps at least one", () => {
  const { document } = draftTable();
  const empty = setShotTable(document, TABLE, emptyShotTable({ aspectRatio: "16:9" }));
  const [only] = view(empty).shots;
  assert.equal(removeShot(empty, TABLE, only?.id as string, titles), empty);
  assert.equal(readShotTable(setShotTable(empty, TABLE, undefined), TABLE), null);
});

const without = (document: NodeFlowDocument, id: string | undefined) =>
  removeNodeFlowSelectionPruned(document, [id as string], []);

test("words changed on the canvas stay in the table after their node is deleted or left behind", () => {
  const { document } = placed();
  const [first] = view(document).shots;
  const edited = {
    ...document,
    nodes: document.nodes.map((item) =>
      item.id === first?.imageNodeId
        ? { ...item, draft: { ...item.draft, prompt: "Lin sings", promptParts: undefined } }
        : item,
    ),
  };
  assert.equal(view(without(edited, first?.imageNodeId)).shots[0]?.scene, "Lin sings");
  const { document: copied, nodeIds } = copyNodeFlowSelection(edited, edited, [TABLE]);
  assert.equal(readShotTable(copied, nodeIds[0] as string)?.shots[0]?.scene, "Lin sings");
});

test("a clip made again after a deletion speaks its line again", () => {
  const { document, createId } = placed();
  const [, second] = view(document).shots;
  const again = placeShotTable(without(document, second?.videoNodeId), TABLE, { titles, createId });
  assert.ok(!("error" in again));
  const clip = view(again.document).shots[1]?.videoNodeId;
  assert.match(node(again.document, clip).draft.prompt, /Zhou says: "Anything hot left\?"$/);
});

test("changing the cast keeps what the user added to the prompt", () => {
  const { document, createId } = placed();
  const [, , third] = view(document).shots;
  const lin = view(document).cast[0]?.id as string;
  const extra = {
    ...document,
    nodes: document.nodes.map((item) =>
      item.id === third?.imageNodeId
        ? {
            ...item,
            draft: {
              ...item.draft,
              prompt: `${item.draft.prompt}\n\nShot on film.`,
              promptParts: [
                ...(item.draft.promptParts ?? []),
                { type: "text" as const, text: "\n\nShot on film." },
              ],
            },
          }
        : item,
    ),
  };
  const renamed = updateCast(extra, TABLE, lin, { name: "May" }, titles, createId);
  valid(renamed);
  assert.equal(
    node(renamed, third?.imageNodeId).draft.prompt,
    "Lin hands Zhou a bun\n\nReference pictures, keep face and clothes: May {{Image 1}}, Zhou {{Image 2}}\n\nShot on film.",
  );
  const alone = updateShot(
    renamed,
    TABLE,
    third?.id as string,
    { castIds: [lin] },
    titles,
    createId,
  );
  assert.match(
    node(alone, third?.imageNodeId).draft.prompt,
    /clothes: May \{\{Image 1\}\}\n\nShot on film\.$/,
  );
  const nobody = updateShot(alone, TABLE, third?.id as string, { castIds: [] }, titles, createId);
  assert.equal(
    node(nobody, third?.imageNodeId).draft.prompt,
    "Lin hands Zhou a bun\n\nShot on film.",
  );
});

test("a photo in place of a character leaves nothing behind to pay for", () => {
  const { document, createId } = placed();
  const [lin] = view(document).cast;
  const photo = createNodeFlowNode(
    "image",
    { x: 0, y: 5_000 },
    { id: "photo", media: { id: "p", url: "https://img.berryon.ai/p.png" } },
  );
  const next = updateCast(
    { ...document, nodes: [...document.nodes, photo] },
    TABLE,
    lin?.id as string,
    { nodeId: "photo" },
    titles,
    createId,
  );
  assert.ok(!next.nodes.some((item) => item.id === lin?.nodeId));
  assert.ok(!next.groups?.some((group) => group.nodeIds.includes(lin?.nodeId as string)));
});

test("a stage can always be made: alone, or grouped again after ungrouping", () => {
  const { document } = placed();
  const loose = { ...document, groups: undefined };
  const { document: grouped, groupId } = groupShotStage(loose, view(loose), "image", "Pictures");
  assert.ok(groupId);
  valid(grouped);
  const { document: draft, createId } = draftTable();
  const [first, second, third] = view(draft).shots;
  let single = removeShot(draft, TABLE, second?.id as string, titles);
  single = removeShot(single, TABLE, third?.id as string, titles);
  single = updateShot(single, TABLE, first?.id as string, { castIds: [] }, titles);
  const one = placeShotTable(single, TABLE, { titles, createId });
  assert.ok(!("error" in one));
  assert.equal(pendingShotNodes(view(one.document), "image").length, 1);
});

test("a canvas without room for every connection refuses the table", () => {
  const { document, createId } = draftTable();
  const ends = Array.from({ length: 42 }, (_, index) =>
    createNodeFlowNode("image", { x: index * 300, y: 9_000 }, { id: `i${index}` }),
  );
  const edges = ends
    .flatMap((source, from) =>
      ends.slice(from + 1).map((target) => ({
        id: `${source.id}-${target.id}`,
        source: source.id,
        target: target.id,
      })),
    )
    .slice(0, 399);
  const busy = { ...document, nodes: [...document.nodes, ...ends], edges };
  assert.deepEqual(placeShotTable(busy, TABLE, { titles, createId }), { error: "full" });
});
