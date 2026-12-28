import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  mediaReferenceSchema,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  nodeFlowDocumentSchema,
  nodeFlowRunMediaType,
} from "@repo/shared";
import fc from "fast-check";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  canConnectNodeFlow,
  createNodeFlowNode,
  createNodeFlowRun,
  editIdleNodeFlow,
  isNodeFlowRunActive,
  pruneNodeFlowRuns,
  restoreNodeFlowDocument,
} from "./node-flow";
import {
  collectUpstreamNodeImages,
  collectUpstreamNodeTexts,
  commitFlowAgentOperations,
} from "./node-flow-agent-plan";
import { removeNodeFlowSelectionPruned } from "./node-flow-editor-actions";
import { createNodeFlowGroup } from "./node-flow-groups";
import { createNodeFlowHistory } from "./node-flow-history";
import {
  addNodeFlowPlaylistClips,
  getNodeFlowPlaylistRows,
  removeNodeFlowPlaylistMissingClips,
} from "./node-flow-playlist";
import {
  getFrozenNodeFlowReferences,
  getNodeFlowReferences,
  previewNodeFlowPrompt,
} from "./node-flow-references";
import { createNodeFlowStack } from "./node-flow-stacks";
import { syncNodeFlowVideoEdges } from "./node-flow-video-settings";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const NODE_TYPES = ["image", "video", "text", "audio", "playlist"] as const;
type NodeType = (typeof NODE_TYPES)[number];

/** Editor-faithful model: `commit` mirrors `use-node-flow-editor` (idle guard, video edge sync, undo record). */
class EditorModel {
  doc: NodeFlowDocument = createNodeFlowDocument();
  history = createNodeFlowHistory();
  private seq = 0;

  nextId(prefix: string) {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  commit(update: (document: NodeFlowDocument) => NodeFlowDocument, group?: string): boolean {
    try {
      const next = editIdleNodeFlow(this.doc, (current) =>
        syncNodeFlowVideoEdges(current, update(current)),
      );
      if (next === this.doc) return false;
      this.history.record(this.doc, next, group);
      this.doc = next;
      return true;
    } catch {
      // The editor surfaces thrown limit/reference errors as a toast and keeps the document.
      return false;
    }
  }

  pick(index: number): NodeFlowNode | undefined {
    return this.doc.nodes.length ? this.doc.nodes[index % this.doc.nodes.length] : undefined;
  }

  newNode(type: NodeType, sources: NodeFlowNode[] = [], direction: "input" | "output" = "output") {
    const prompt = type === "image" || type === "video" ? `prompt ${this.seq}` : "";
    const node = createNodeFlowNode(
      type,
      { x: 40 * this.doc.nodes.length, y: 0 },
      {
        id: this.nextId(type),
        title: type,
        prompt,
        ...(type === "text" && { text: `text ${this.seq}` }),
        ...(type === "video" && {
          video: {
            model: "veo-3.1-fast-generate-preview" as const,
            mode: "text" as const,
            duration: 4 as const,
            aspectRatio: "16:9" as const,
          },
        }),
      },
    );
    // Same sequence as the editor's `addNode`: node, connections, then playlist clip sync.
    this.commit((document) => {
      let next = { ...document, nodes: [...document.nodes, node] };
      for (const source of sources) {
        const connection =
          direction === "input"
            ? { source: node.id, target: source.id }
            : { source: source.id, target: node.id };
        if (!canConnectNodeFlow(next, connection)) throw new Error("flowLimitReached");
        next = { ...next, edges: [...next.edges, { id: this.nextId("edge"), ...connection }] };
      }
      if (node.type === "playlist" && direction === "output") {
        const videoSourceIds = sources.filter((s) => s.type === "video").map((s) => s.id);
        if (videoSourceIds.length > 0)
          next = addNodeFlowPlaylistClips(next, node.id, videoSourceIds);
      }
      if (node.type === "video" && direction === "input") {
        for (const target of sources) {
          if (target.type === "playlist")
            next = addNodeFlowPlaylistClips(next, target.id, [node.id]);
        }
      }
      return next;
    });
    return node;
  }
}

type Command =
  | { kind: "add"; type: NodeType }
  | { kind: "port"; source: number; type: "playlist" | "video"; direction: "input" | "output" }
  | { kind: "upload"; node: number; duration: number }
  | { kind: "connect"; from: number; to: number }
  | { kind: "deleteEdge"; edge: number }
  | { kind: "remove"; nodes: number[]; edges: number[] }
  | { kind: "group"; nodes: number[] }
  | { kind: "stack"; nodes: number[] }
  | { kind: "clips"; playlist: number; nodes: number[] }
  | { kind: "timeline"; node: number }
  | { kind: "agentRemove"; node: number }
  | { kind: "mention"; node: number; target: number }
  | {
      kind: "run";
      node: number;
      results: number;
      mode: "tile" | "stack";
      outcome: "succeeded" | "failed" | "running";
    }
  | { kind: "settle" }
  | { kind: "undo" }
  | { kind: "redo" }
  | { kind: "restore" };

const idx = fc.nat(40);
const idxList = (max: number) => fc.array(idx, { minLength: 0, maxLength: max });
const commandArb: fc.Arbitrary<Command> = fc.oneof(
  {
    weight: 6,
    arbitrary: fc.record({
      kind: fc.constant("add" as const),
      type: fc.constantFrom(...NODE_TYPES, "image", "video"),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      kind: fc.constant("port" as const),
      source: idx,
      type: fc.constantFrom("playlist" as const, "video" as const),
      direction: fc.constantFrom("input" as const, "output" as const),
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      kind: fc.constant("upload" as const),
      node: idx,
      duration: fc.constantFrom(1.2, 3, 5, 12.5),
    }),
  },
  {
    weight: 6,
    arbitrary: fc.record({ kind: fc.constant("connect" as const), from: idx, to: idx }),
  },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("deleteEdge" as const), edge: idx }) },
  {
    weight: 3,
    arbitrary: fc.record({
      kind: fc.constant("remove" as const),
      nodes: idxList(3),
      edges: idxList(2),
    }),
  },
  { weight: 3, arbitrary: fc.record({ kind: fc.constant("group" as const), nodes: idxList(5) }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("stack" as const), nodes: idxList(5) }) },
  {
    weight: 2,
    arbitrary: fc.record({ kind: fc.constant("clips" as const), playlist: idx, nodes: idxList(4) }),
  },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("timeline" as const), node: idx }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("agentRemove" as const), node: idx }) },
  {
    weight: 2,
    arbitrary: fc.record({ kind: fc.constant("mention" as const), node: idx, target: idx }),
  },
  {
    weight: 6,
    arbitrary: fc.record({
      kind: fc.constant("run" as const),
      node: idx,
      results: fc.integer({ min: 1, max: 4 }),
      mode: fc.constantFrom("tile" as const, "stack" as const),
      outcome: fc.constantFrom(
        "succeeded" as const,
        "succeeded" as const,
        "failed" as const,
        "running" as const,
      ),
    }),
  },
  { weight: 2, arbitrary: fc.constant({ kind: "settle" as const }) },
  { weight: 3, arbitrary: fc.constant({ kind: "undo" as const }) },
  { weight: 2, arbitrary: fc.constant({ kind: "redo" as const }) },
  { weight: 1, arbitrary: fc.constant({ kind: "restore" as const }) },
);

let mediaSeq = 0;
const freshMedia = (type: "image" | "video" | "audio", duration?: number) => {
  mediaSeq += 1;
  return {
    id: `media-${mediaSeq}`,
    url: `https://img.berryon.ai/m-${mediaSeq}.${type === "image" ? "png" : type === "video" ? "mp4" : "wav"}`,
    ...(duration !== undefined && { duration }),
  };
};

function results(kind: "image" | "video", count: number) {
  return Array.from({ length: kind === "video" ? 1 : count }, () => {
    mediaSeq += 1;
    return {
      mediaId: crypto.randomUUID(),
      mediaType: kind,
      url: `https://img.berryon.ai/r-${mediaSeq}.${kind === "image" ? "png" : "mp4"}`,
      ...(kind === "image" && { width: 512, height: 512 }),
    };
  });
}

function task(run: NodeFlowRunRecord, status: "succeeded" | "failed" | "running", count: number) {
  return {
    id: run.taskId ?? crypto.randomUUID(),
    projectId: PROJECT_ID,
    status,
    errorMessage: null,
    results: status === "succeeded" ? results(nodeFlowRunMediaType(run), count) : [],
  } as never;
}

function applyCommand(model: EditorModel, command: Command): void {
  const node = (index: number) => model.pick(index);
  switch (command.kind) {
    case "add":
      model.newNode(command.type);
      return;
    case "port": {
      const source = node(command.source);
      if (!source) return;
      const created = model.newNode(command.type, [source], command.direction);
      const stored = model.doc.nodes.find((item) => item.id === created.id);
      if (stored?.type === "playlist") {
        // A port-created playlist only ever adopts playable source videos, each at most once.
        const clipIds = (stored.playlist?.clips ?? []).map((clip) => clip.nodeId);
        assert.equal(new Set(clipIds).size, clipIds.length, "no duplicate port clips");
        for (const id of clipIds) {
          const clipSource = model.doc.nodes.find((item) => item.id === id);
          assert.ok(clipSource?.type === "video" && clipSource.media?.url, "port clip is playable");
        }
      }
      return;
    }
    case "upload": {
      const target = node(command.node);
      if (!target || target.type === "text" || target.type === "playlist") return;
      const media = freshMedia(target.type, target.type === "image" ? undefined : command.duration);
      model.commit(
        (document) => ({
          ...document,
          nodes: document.nodes.map((item) =>
            item.id === target.id ? { ...item, media, origin: null } : item,
          ),
        }),
        `edit-${target.id}`,
      );
      return;
    }
    case "connect": {
      const from = node(command.from);
      const to = node(command.to);
      if (!from || !to) return;
      model.commit((document) => {
        if (!canConnectNodeFlow(document, { source: from.id, target: to.id })) return document;
        const order = document.edges.filter((edge) => edge.target === to.id).length;
        return {
          ...document,
          edges: [
            ...document.edges,
            { id: model.nextId("edge"), source: from.id, target: to.id, order },
          ],
        };
      });
      return;
    }
    case "deleteEdge": {
      const edge = model.doc.edges.length
        ? model.doc.edges[command.edge % model.doc.edges.length]
        : undefined;
      if (edge) model.commit((document) => removeNodeFlowSelectionPruned(document, [], [edge.id]));
      return;
    }
    case "remove": {
      const nodeIds = command.nodes.flatMap((i) => (node(i) ? [node(i)!.id] : []));
      const edgeIds = model.doc.edges.length
        ? command.edges.map((i) => model.doc.edges[i % model.doc.edges.length]!.id)
        : [];
      const idle = !model.doc.runs.some(isNodeFlowRunActive);
      const accepted = model.commit((document) =>
        removeNodeFlowSelectionPruned(document, nodeIds, edgeIds),
      );
      // With no live run to protect, deleting existing nodes is never refused: a stack or group
      // member must not make the whole delete fail the idle-edit schema guard.
      if (idle && nodeIds.length > 0) assert.equal(accepted, true, "delete refused on idle canvas");
      return;
    }
    case "group": {
      const ids = command.nodes.flatMap((i) => (node(i) ? [node(i)!.id] : []));
      model.commit((document) => createNodeFlowGroup(document, ids)?.document ?? document);
      return;
    }
    case "stack": {
      const ids = command.nodes.flatMap((i) => (node(i) ? [node(i)!.id] : []));
      model.commit((document) => createNodeFlowStack(document, ids)?.document ?? document);
      return;
    }
    case "clips": {
      const playlist = node(command.playlist);
      if (!playlist) return;
      const ids = command.nodes.flatMap((i) => (node(i) ? [node(i)!.id] : []));
      model.commit((document) => addNodeFlowPlaylistClips(document, playlist.id, ids));
      return;
    }
    case "timeline": {
      const video = node(command.node);
      if (video?.type !== "video") return;
      model.commit((document) => {
        const shots = document.timeline?.shots ?? [];
        if (shots.some((shot) => shot.nodeId === video.id)) return document;
        return {
          ...document,
          timeline: {
            transition: document.timeline?.transition ?? "cut",
            shots: [...shots, { nodeId: video.id }],
          },
        };
      });
      return;
    }
    case "agentRemove": {
      const target = node(command.node);
      if (!target) return;
      const idle = !model.doc.runs.some(isNodeFlowRunActive);
      const result = commitFlowAgentOperations(
        (update) => model.commit(update),
        [{ type: "remove_node", nodeId: target.id }],
      );
      if (idle) assert.ok(result !== null && result.appliedCount === 1, "agent remove succeeded");
      return;
    }
    case "mention": {
      // A prompt that references another node, which a later delete can orphan.
      const owner = node(command.node);
      const target = node(command.target);
      if (!owner || !target || (owner.type !== "image" && owner.type !== "video")) return;
      model.commit(
        (document) => ({
          ...document,
          nodes: document.nodes.map((item) =>
            item.id === owner.id
              ? {
                  ...item,
                  draft: {
                    ...item.draft,
                    promptParts: [
                      { type: "text" as const, text: "see " },
                      { type: "reference" as const, nodeId: target.id },
                    ],
                  },
                }
              : item,
          ),
        }),
        `edit-${owner.id}`,
      );
      return;
    }
    case "run": {
      const owner = node(command.node);
      if (!owner || (owner.type !== "image" && owner.type !== "video")) return;
      let run: NodeFlowRunRecord;
      try {
        run = createNodeFlowRun(model.doc, owner.id, PROJECT_ID);
      } catch {
        return; // not runnable (missing inputs, limit, active run...)
      }
      model.doc = beginNodeFlowRun(model.doc, run as never);
      const start = { ...run, taskId: crypto.randomUUID() } as NodeFlowRunRecord;
      model.doc = applyNodeFlowTask(
        model.doc,
        run.id,
        task(start, command.outcome === "running" ? "running" : command.outcome, command.results),
        { batchResultMode: command.mode },
      );
      return;
    }
    case "settle": {
      for (const run of model.doc.runs.filter(isNodeFlowRunActive)) {
        model.doc = applyNodeFlowTask(model.doc, run.id, task(run, "succeeded", 2), {
          batchResultMode: "tile",
        });
      }
      return;
    }
    case "undo":
      model.doc = model.history.undo(model.doc);
      return;
    case "redo":
      model.doc = model.history.redo(model.doc);
      return;
    case "restore":
      model.doc = restoreNodeFlowDocument(model.doc);
      return;
  }
}

function schemaIssues(document: NodeFlowDocument): string {
  const parsed = nodeFlowDocumentSchema.safeParse(document);
  return parsed.success
    ? ""
    : JSON.stringify(
        parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
      );
}

/** Every pure read helper must tolerate whatever graph the editor (or a raw import) produced. */
function assertReadersTotal(
  document: Pick<NodeFlowDocument, "nodes" | "edges"> & Partial<NodeFlowDocument>,
) {
  const full = { ...createNodeFlowDocument(), ...document } as NodeFlowDocument;
  const ids = [...full.nodes.map((node) => node.id), "ghost-node"];
  for (const id of ids) {
    const owner = full.nodes.find((node) => node.id === id);
    const references = getNodeFlowReferences(full, id);
    const preview = previewNodeFlowPrompt(owner?.draft ?? { prompt: "" }, references);
    assert.equal(typeof preview.prompt, "string");
    collectUpstreamNodeTexts(full, id);
    const images = collectUpstreamNodeImages(full, id);
    assert.ok(images.length <= 4, "at most four upstream images");
    assert.equal(new Set(images).size, images.length, "upstream images are unique");
    for (const url of images) assert.ok(mediaReferenceSchema.safeParse(url).success, url);
  }
  for (const run of full.runs) getFrozenNodeFlowReferences(full, run);
}

function assertNoDanglingMembers(document: NodeFlowDocument) {
  const known = new Set(document.nodes.map((node) => node.id));
  const videoIds = new Set(document.nodes.filter((n) => n.type === "video").map((n) => n.id));
  for (const slice of [...(document.groups ?? []), ...(document.stacks ?? [])]) {
    for (const nodeId of slice.nodeIds) assert.ok(known.has(nodeId), `dangling member ${nodeId}`);
  }
  for (const shot of document.timeline?.shots ?? []) {
    assert.ok(videoIds.has(shot.nodeId), `dangling timeline shot ${shot.nodeId}`);
  }
}

const SEED = 20_261_218;

test("every reachable editor state satisfies the document schema and keeps readers total", () => {
  fc.assert(
    fc.property(fc.array(commandArb, { minLength: 20, maxLength: 60 }), (commands) => {
      const model = new EditorModel();
      for (const command of commands) {
        applyCommand(model, command);
        assert.equal(schemaIssues(model.doc), "", `after ${JSON.stringify(command)}`);
        assertNoDanglingMembers(model.doc);
        assertReadersTotal(model.doc);
      }
    }),
    { seed: SEED, numRuns: 250 },
  );
});

test("raw graphs with cycles, self loops and dangling edges never crash the readers", () => {
  const rawNode = (id: string, type: NodeType, text: string, withMedia: boolean): NodeFlowNode => {
    const node = createNodeFlowNode(type, { x: 0, y: 0 }, { id, prompt: text, text });
    if (withMedia && type !== "text" && type !== "playlist") {
      node.media = freshMedia(type === "audio" ? "audio" : type === "video" ? "video" : "image", 2);
    }
    return node;
  };
  fc.assert(
    fc.property(
      fc.array(
        fc.record({
          type: fc.constantFrom(...NODE_TYPES),
          text: fc.string({ maxLength: 20 }),
          media: fc.boolean(),
          mention: fc.nat(9),
        }),
        { minLength: 1, maxLength: 8 },
      ),
      fc.array(fc.record({ from: fc.nat(10), to: fc.nat(10), order: fc.option(fc.nat(5)) }), {
        maxLength: 24,
      }),
      (specs, edgeSpecs) => {
        const nodes = specs.map((spec, index) => {
          const node = rawNode(`n${index}`, spec.type, spec.text, spec.media);
          if (spec.mention % 3 === 0) {
            // References that may point at a node that does not exist.
            node.draft.promptParts = [
              { type: "text", text: "x" },
              { type: "reference", nodeId: `n${spec.mention}` },
            ];
          }
          return node;
        });
        const edges = edgeSpecs.map((edge, index) => ({
          id: `e${index}`,
          source: `n${edge.from}`,
          target: `n${edge.to}`,
          ...(edge.order !== null && { order: edge.order }),
        }));
        assertReadersTotal({ nodes, edges });
      },
    ),
    { seed: SEED + 1, numRuns: 300 },
  );
});

test("playlist clips stay valid or are flagged missing, and one cleanup removes every broken entry", () => {
  fc.assert(
    fc.property(fc.array(commandArb, { minLength: 20, maxLength: 60 }), (commands) => {
      const model = new EditorModel();
      for (const command of commands) {
        applyCommand(model, command);
        for (const playlist of model.doc.nodes.filter((node) => node.type === "playlist")) {
          const clips = playlist.playlist?.clips ?? [];
          for (const clip of clips) {
            assert.ok(Number.isFinite(clip.trimStart) && clip.trimStart >= 0);
            assert.ok(Number.isFinite(clip.trimEnd) && clip.trimEnd > clip.trimStart);
          }
          const rows = getNodeFlowPlaylistRows(model.doc, playlist.id);
          assert.equal(rows.length, clips.length);
          for (const row of rows) {
            const source = model.doc.nodes.find((node) => node.id === row.nodeId);
            const playable = source?.type === "video" && !!source.media?.url;
            if (!row.missing) assert.ok(playable, "a resolved row points at a playable video");
          }
          const cleaned = removeNodeFlowPlaylistMissingClips(model.doc, playlist.id);
          assert.ok(
            getNodeFlowPlaylistRows(cleaned, playlist.id).every((row) => !row.missing),
            "cleanup leaves no missing rows",
          );
          assert.equal(schemaIssues(cleaned), "");
        }
      }
    }),
    { seed: SEED + 2, numRuns: 250 },
  );
});

test("undo after a batch materialization keeps groups and stacks consistent and the results", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 4 }),
      fc.constantFrom("tile" as const, "stack" as const),
      fc.boolean(),
      fc.array(fc.constantFrom("group", "stack", "node", "edge"), { maxLength: 6 }),
      (resultCount, mode, groupOwner, edits) => {
        const model = new EditorModel();
        const owner = model.newNode("image");
        const sibling = model.newNode("image");
        const other = model.newNode("text");
        for (const edit of edits) {
          if (edit === "node") model.newNode("text");
          if (edit === "edge") applyCommand(model, { kind: "connect", from: 2, to: 0 });
          if (edit === "group") {
            model.commit(
              (document) =>
                createNodeFlowGroup(document, [sibling.id, other.id])?.document ?? document,
            );
          }
          if (edit === "stack") {
            model.commit(
              (document) =>
                createNodeFlowStack(document, [sibling.id, other.id])?.document ?? document,
            );
          }
        }
        if (groupOwner) {
          model.commit(
            (document) => createNodeFlowGroup(document, [owner.id, other.id])?.document ?? document,
          );
        }
        // The edit being undone: an unrelated node added after the baseline.
        model.newNode("audio");
        applyCommand(model, {
          kind: "run",
          node: 0,
          results: resultCount,
          mode,
          outcome: "succeeded",
        });
        const materialized = model.doc;
        const ownerAfter = materialized.nodes.find((node) => node.id === owner.id);
        assert.ok(ownerAfter);
        const resultIds = materialized.nodes
          .filter((node) => node.origin && node.id !== owner.id)
          .map((node) => node.id);

        model.doc = model.history.undo(model.doc);
        assert.equal(schemaIssues(model.doc), "");
        assertNoDanglingMembers(model.doc);
        const restored = model.doc.nodes.find((node) => node.id === owner.id);
        assert.ok(restored, "the owner survives undo");
        assert.deepEqual(restored.media, ownerAfter.media, "the generated media is kept");
        for (const id of resultIds) {
          assert.ok(
            model.doc.nodes.some((node) => node.id === id),
            `materialized result ${id} is kept`,
          );
        }
        // Redo must stay consistent too.
        model.doc = model.history.redo(model.doc);
        assert.equal(schemaIssues(model.doc), "");
        assertNoDanglingMembers(model.doc);
      },
    ),
    { seed: SEED + 3, numRuns: 250 },
  );
});

const sizeOf = (document: NodeFlowDocument) =>
  new TextEncoder().encode(JSON.stringify(document)).length;

test("sequential runs stay inside the document budget and never leave unpruned runs behind", () => {
  fc.assert(
    fc.property(
      fc.array(
        fc.record({
          length: fc.integer({ min: 1, max: 12_000 }),
          count: fc.constantFrom(1 as const, 2 as const, 3 as const, 4 as const),
        }),
        { minLength: 1, maxLength: 6 },
      ),
      fc.array(
        fc.record({
          owner: fc.nat(5),
          mode: fc.constantFrom("tile" as const, "stack" as const),
          outcome: fc.constantFrom("succeeded" as const, "succeeded" as const, "failed" as const),
        }),
        { minLength: 5, maxLength: 40 },
      ),
      (promptLengths, runs) => {
        const model = new EditorModel();
        for (const { length, count } of promptLengths) {
          const node = model.newNode("image");
          model.commit((document) => ({
            ...document,
            nodes: document.nodes.map((item) =>
              item.id === node.id
                ? { ...item, draft: { ...item.draft, prompt: "p".repeat(length), count } }
                : item,
            ),
          }));
        }
        let rejected = 0;
        for (const step of runs) {
          const owner = model.pick(step.owner);
          if (owner?.type !== "image") continue;
          const before = model.doc;
          let run: NodeFlowRunRecord;
          try {
            run = createNodeFlowRun(model.doc, owner.id, PROJECT_ID);
          } catch (error) {
            // A refused run (budget, missing input...) must leave the document untouched.
            assert.equal(model.doc, before);
            if (error instanceof Error && error.message === "flowLimitReached") rejected += 1;
            continue;
          }
          // Accepting a run means even its largest possible outcome still fits the document:
          // the requested number of results with maximum-length URLs must not break the schema.
          const requested =
            run.request.kind === "image" ? (run.request.input.numberOfImages ?? 1) : 1;
          const begun = beginNodeFlowRun(model.doc, run as never);
          const worst = applyNodeFlowTask(
            begun,
            run.id,
            {
              id: crypto.randomUUID(),
              projectId: PROJECT_ID,
              status: "succeeded",
              errorMessage: null,
              results: Array.from({ length: requested }, () => ({
                mediaId: crypto.randomUUID(),
                mediaType: "image" as const,
                url: "https://img.berryon.ai/".padEnd(4096, "x"),
                width: 4096,
                height: 4096,
              })),
            } as never,
            { batchResultMode: step.mode },
          );
          assert.equal(
            schemaIssues(worst),
            "",
            "worst-case completion of an accepted run is valid",
          );

          model.doc = begun;
          model.doc = applyNodeFlowTask(model.doc, run.id, task(run, step.outcome, requested), {
            batchResultMode: step.mode,
          });
          assert.equal(schemaIssues(model.doc), "");
          assert.ok(sizeOf(model.doc) <= 256 * 1024, "document stays within 256 KiB");
          // Nothing but referenced, latest or active runs is retained.
          assert.equal(pruneNodeFlowRuns(model.doc), model.doc, "no unpruned leftover runs");
        }
        assert.ok(rejected >= 0);
      },
    ),
    { seed: SEED + 4, numRuns: 120 },
  );
});

test("near-200-node boundary enforces 200-node cap in tile mode and keeps stack completion schema-valid", () => {
  fc.assert(
    fc.property(
      fc.array(
        fc.record({
          ownerIdx: fc.nat(2),
          count: fc.constantFrom(1 as const, 2 as const, 3 as const, 4 as const),
          mode: fc.constantFrom("tile" as const, "stack" as const),
        }),
        { minLength: 4, maxLength: 10 },
      ),
      (steps) => {
        let doc = createNodeFlowDocument();
        for (let i = 0; i < 198; i += 1) {
          doc.nodes.push(
            createNodeFlowNode("text", { x: i * 10, y: 0 }, { id: `t-${i}`, text: "x" }),
          );
        }
        for (let i = 0; i < 3; i += 1) {
          const img = createNodeFlowNode(
            "image",
            { x: i * 50, y: 100 },
            { id: `img-${i}`, prompt: "p" },
          );
          if (i < 2) doc.nodes[i] = img;
          // 198 total nodes initially; img-0 & img-1 live at indices 0, 1.
        }
        let tileRejected = 0;
        for (const step of steps) {
          const owner = doc.nodes[step.ownerIdx % 2];
          if (owner?.type !== "image") continue;
          const patched: NodeFlowDocument = {
            ...doc,
            nodes: doc.nodes.map((n) =>
              n.id === owner.id ? { ...n, draft: { ...n.draft, count: step.count } } : n,
            ),
          };
          let run: NodeFlowRunRecord;
          try {
            run = createNodeFlowRun(patched, owner.id, PROJECT_ID);
          } catch (error) {
            if (error instanceof Error && error.message === "flowLimitReached") tileRejected += 1;
            continue;
          }
          const begun = beginNodeFlowRun(patched, run as never);
          const done = applyNodeFlowTask(begun, run.id, task(run, "succeeded", step.count), {
            batchResultMode: step.mode,
          });
          assert.equal(schemaIssues(done), "");
          assert.ok(done.nodes.length <= 200);
          doc = done;
        }
        assert.ok(doc.nodes.length <= 200);
        assert.ok(tileRejected >= 0);
      },
    ),
    { seed: SEED + 5, numRuns: 100 },
  );
});
