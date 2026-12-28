import assert from "node:assert/strict";
import test from "node:test";
import {
  buildNodeFlowSubmission,
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowGroup,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  previewNodeFlowRequest,
  quoteNodeFlowRequest,
} from "@repo/shared";
import fc from "fast-check";
import {
  createNodeFlowNode,
  createNodeFlowRun,
  isNodeFlowConnectionTypeAllowed,
} from "./node-flow";
import {
  collectNodeFlowGroupExecutionRecoveryNodeIds,
  type NodeFlowGroupExecutionPlan,
  planNodeFlowGroupExecution,
} from "./node-flow-group-execution";
import { clampNodeFlowVideoSettings, syncNodeFlowVideoEdges } from "./node-flow-video-settings";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const GROUP_ID = "g";
const SEED = 20_261_219;

type NodeType = NodeFlowNode["type"];
type RunState = "idle" | "active" | "succeeded" | "succeededNoMedia" | "failed" | "unknown";

interface NodeSpec {
  type: NodeType;
  state: RunState;
  /** Whether a failed/unknown node still holds media from an earlier success. */
  keepsMedia: boolean;
  /** Ready clip length in seconds (valid range for the happywan clip window). */
  duration: number;
}

interface EdgeSpec {
  from: number;
  to: number;
  keep: boolean;
}

const TYPES: readonly NodeType[] = ["image", "video", "text", "audio", "playlist"];
const GENERATING = new Set<NodeType>(["image", "video"]);

const specArb: fc.Arbitrary<NodeSpec> = fc.record({
  type: fc.constantFrom(...TYPES),
  state: fc.constantFrom<RunState>(
    "idle",
    "active",
    "succeeded",
    "succeededNoMedia",
    "failed",
    "unknown",
  ),
  keepsMedia: fc.boolean(),
  duration: fc.constantFrom(2, 2.5, 3, 4, 6, 8),
});

/** Spec lists with a pair mask: `keep` decides which allowed forward/back edges exist. */
const graphArb = fc.record({
  specs: fc.array(specArb, { minLength: 2, maxLength: 8 }),
  edges: fc.array(
    fc.record({ from: fc.nat(7), to: fc.nat(7), keep: fc.boolean() }) as fc.Arbitrary<EdgeSpec>,
    { maxLength: 24 },
  ),
});

let runTemplate: NodeFlowRunRecord | null = null;
function makeRun(
  nodeId: string,
  kind: "image" | "video",
  status: NodeFlowRunRecord["status"],
  withResults: boolean,
): NodeFlowRunRecord {
  if (!runTemplate) {
    const owner = createNodeFlowDocument();
    owner.nodes.push(
      createNodeFlowNode("image", { x: 0, y: 0 }, { id: "owner", prompt: "Prompt" }),
    );
    runTemplate = createNodeFlowRun(owner, "owner", PROJECT_ID);
  }
  const mediaId = crypto.randomUUID();
  return {
    ...runTemplate,
    id: crypto.randomUUID(),
    nodeId,
    status,
    results: withResults
      ? [{ mediaId, mediaType: kind, url: `https://img.berryon.ai/${mediaId}.png` }]
      : [],
  } as NodeFlowRunRecord;
}

interface BuiltGraph {
  document: NodeFlowDocument;
  ids: string[];
  cyclic: boolean;
}

/**
 * Builds a document whose edges are always type-legal. Forward edges (low → high index) keep the
 * graph acyclic; `allowBack` also keeps legal high → low edges, which may close cycles.
 */
function buildGraph(
  specs: readonly NodeSpec[],
  edgeSpecs: readonly EdgeSpec[],
  options: { allowBack?: boolean; include?: (index: number, spec: NodeSpec) => boolean } = {},
): BuiltGraph {
  const include = options.include ?? (() => true);
  const kept = specs
    .map((spec, index) => ({ spec, index }))
    .filter((e) => include(e.index, e.spec));
  const base = createNodeFlowDocument();
  const ids = new Map<number, string>();
  for (const { spec, index } of kept) {
    const id = `n${index}`;
    ids.set(index, id);
    const node = createNodeFlowNode(
      spec.type,
      { x: index * 20, y: 0 },
      {
        id,
        title: `Node ${index}`,
        prompt: GENERATING.has(spec.type) ? `prompt ${index}` : "",
        ...(spec.type === "text" && { text: `text ${index}` }),
        ...(spec.type === "video" && {
          video: {
            ...clampNodeFlowVideoSettings("happywan", { mode: "text", duration: spec.duration }),
          },
        }),
      },
    );
    const holdsMedia =
      spec.type === "audio" ||
      spec.state === "succeeded" ||
      ((spec.state === "failed" || spec.state === "unknown") && spec.keepsMedia);
    if (holdsMedia && spec.type !== "text" && spec.type !== "playlist") {
      const mediaId = crypto.randomUUID();
      node.media = {
        id: mediaId,
        url: `https://img.berryon.ai/${mediaId}.${spec.type === "image" ? "png" : spec.type === "video" ? "mp4" : "wav"}`,
        ...(spec.type !== "image" && { duration: spec.duration }),
      };
    }
    base.nodes.push(node);
    if (GENERATING.has(spec.type) && spec.state !== "idle" && spec.state !== "succeededNoMedia") {
      const status = spec.state === "active" ? "queued" : spec.state;
      base.runs.push(
        makeRun(id, spec.type as "image" | "video", status, spec.state === "succeeded"),
      );
    }
    if (GENERATING.has(spec.type) && spec.state === "succeededNoMedia") {
      // The newest run succeeded but the card's media was cleared afterwards.
      base.runs.push(makeRun(id, spec.type as "image" | "video", "succeeded", true));
    }
  }
  const typeOf = new Map(kept.map(({ spec, index }) => [index, spec.type]));
  const seenPairs = new Set<string>();
  const edges: NodeFlowDocument["edges"] = [];
  let cyclic = false;
  for (const { from, to, keep } of edgeSpecs) {
    const a = from % specs.length;
    const b = to % specs.length;
    if (!keep || a === b || !ids.has(a) || !ids.has(b)) continue;
    if (a > b && !options.allowBack) continue;
    const sourceType = typeOf.get(a) as NodeType;
    const targetType = typeOf.get(b) as NodeType;
    if (!isNodeFlowConnectionTypeAllowed(sourceType, targetType)) continue;
    const key = `${a}->${b}`;
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);
    edges.push({ id: `e${edges.length}`, source: `n${a}`, target: `n${b}` });
  }
  // A second pass rejects video targets that would exceed the model's clip/image capacity.
  const capped = edges.filter((edge, index) => {
    const targetType = typeOf.get(Number(edge.target.slice(1)));
    if (targetType !== "video") return true;
    const incoming = edges.slice(0, index + 1).filter((item) => item.target === edge.target);
    return incoming.length <= 6;
  });
  const group: NodeFlowGroup = {
    id: GROUP_ID,
    title: "Group",
    nodeIds: kept.map(({ index }) => `n${index}`),
    color: "blue",
  };
  const document = { ...base, edges: capped, groups: kept.length >= 2 ? [group] : undefined };
  if (!document.groups) delete document.groups;
  cyclic = hasCycle(document);
  // Same edge-sync the editor performs, so every video target carries a mode matching its inputs.
  const synced = syncNodeFlowVideoEdges(base, document);
  return { document: synced, ids: kept.map(({ index }) => `n${index}`), cyclic };
}

function hasCycle(document: Pick<NodeFlowDocument, "nodes" | "edges">): boolean {
  const outgoing = new Map<string, string[]>();
  for (const edge of document.edges) {
    outgoing.set(edge.source, [...(outgoing.get(edge.source) ?? []), edge.target]);
  }
  const state = new Map<string, 1 | 2>();
  const visit = (id: string): boolean => {
    if (state.get(id) === 1) return true;
    if (state.get(id) === 2) return false;
    state.set(id, 1);
    for (const next of outgoing.get(id) ?? []) if (visit(next)) return true;
    state.set(id, 2);
    return false;
  };
  return document.nodes.some((node) => visit(node.id));
}

function plan(document: NodeFlowDocument, options = {}) {
  const result = planNodeFlowGroupExecution(document, GROUP_ID, options);
  assert.ok(result, "the group exists");
  return result;
}

const nodeOf = (document: NodeFlowDocument, id: string) =>
  document.nodes.find((node) => node.id === id) as NodeFlowNode;

test("planned steps are topologically ordered along every intra-group dependency path", () => {
  fc.assert(
    fc.property(graphArb, ({ specs, edges }) => {
      const { document, cyclic } = buildGraph(specs, edges, { allowBack: false });
      assert.equal(cyclic, false);
      const result = plan(document);
      assert.equal(result.reasons.includes("cycle"), false);
      const index = new Map(result.steps.map((step, position) => [step.nodeId, position]));
      // Every in-group path u -> ... -> v between generating steps keeps u before v.
      const adjacency = new Map<string, string[]>();
      for (const edge of document.edges) {
        adjacency.set(edge.source, [...(adjacency.get(edge.source) ?? []), edge.target]);
      }
      for (const step of result.steps) {
        const seen = new Set<string>();
        const stack = [...(adjacency.get(step.nodeId) ?? [])];
        while (stack.length > 0) {
          const next = stack.pop() as string;
          if (seen.has(next)) continue;
          seen.add(next);
          stack.push(...(adjacency.get(next) ?? []));
          if (index.has(next)) {
            assert.ok(
              (index.get(step.nodeId) as number) < (index.get(next) as number),
              `${step.nodeId} must run before ${next}`,
            );
          }
        }
        for (const upstream of step.upstreamNodeIds) {
          assert.ok((index.get(upstream) as number) < (index.get(step.nodeId) as number));
        }
      }
    }),
    { seed: SEED, numRuns: 300 },
  );
});

test("cycles are reported exactly when the graph has one and always block the run", () => {
  fc.assert(
    fc.property(graphArb, ({ specs, edges }) => {
      const { document, cyclic } = buildGraph(specs, edges, { allowBack: true });
      const result = plan(document);
      assert.equal(result.reasons.includes("cycle"), cyclic);
      if (cyclic) assert.equal(result.canRun, false);
    }),
    { seed: SEED + 1, numRuns: 300 },
  );
});

test("context nodes (text, audio, playlist) never add blockers or change the quoted total", () => {
  fc.assert(
    fc.property(graphArb, ({ specs, edges }) => {
      const without = buildGraph(specs, edges, { include: (_, spec) => GENERATING.has(spec.type) });
      const withContext = buildGraph(specs, edges);
      if (without.document.groups === undefined || withContext.document.groups === undefined)
        return;
      const bare = plan(without.document);
      const full = plan(withContext.document);
      // Same generating steps, in the same relative order, at the same quote.
      assert.deepEqual(
        full.steps.map((step) => step.nodeId).sort(),
        bare.steps.map((step) => step.nodeId).sort(),
      );
      if (!bare.reasons.includes("unsupportedInputType")) {
        assert.equal(full.reasons.includes("unsupportedInputType"), false);
      }
      assert.equal(full.reasons.includes("empty"), bare.reasons.includes("empty"));
      assert.equal(full.reasons.includes("unknownCost"), bare.reasons.includes("unknownCost"));
      assert.equal(full.totalMicroUsd, bare.totalMicroUsd);
    }),
    { seed: SEED + 2, numRuns: 300 },
  );
});

test("a generating member whose media was cleared is always pending work and is priced", () => {
  fc.assert(
    fc.property(graphArb, ({ specs, edges }) => {
      const { document } = buildGraph(specs, edges, { allowBack: false });
      const result = plan(document);
      const pendingSteps = result.steps.filter((step) => step.runStatus !== "succeeded");
      for (const step of result.steps) {
        const node = nodeOf(document, step.nodeId);
        // A step reads "succeeded" only while it truly holds result media.
        if (step.runStatus === "succeeded") assert.ok(node.media, `${step.nodeId} holds media`);
        if (node.media === null) assert.notEqual(step.runStatus, "succeeded");
      }
      const cleared = result.steps.filter((step) => nodeOf(document, step.nodeId).media === null);
      for (const step of cleared) assert.ok(pendingSteps.includes(step));
      if (cleared.length > 0 && result.totalMicroUsd !== null) {
        // The confirmed total is exactly the sum of what each pending step displays.
        const shown = pendingSteps.reduce((sum, step) => sum + (step.microUsd ?? 0), 0);
        assert.equal(result.totalMicroUsd, shown);
        assert.ok(result.totalMicroUsd > 0, "cleared members are charged again");
      }
      if (pendingSteps.length === 0 && result.steps.length > 0) {
        assert.ok(result.reasons.includes("nothingToRun"));
      }
    }),
    { seed: SEED + 3, numRuns: 300 },
  );
});

test("invalid ready clip durations block with unsupportedInputType, never unknownCost", () => {
  const invalidDurations = fc.oneof(
    fc.constantFrom(0, 0.5, 1.9, Number.NaN, -3, undefined),
    fc.constant(46),
  );
  fc.assert(
    fc.property(
      invalidDurations,
      fc.constantFrom("video" as const, "audio" as const),
      fc.array(fc.constantFrom(2, 3, 4), { maxLength: 2 }),
      (badDuration, kind, goodDurations) => {
        const document = createNodeFlowDocument();
        const target = createNodeFlowNode(
          "video",
          { x: 0, y: 0 },
          {
            id: "target",
            prompt: "go",
            video: clampNodeFlowVideoSettings("happywan", { mode: "reference", duration: 5 }),
          },
        );
        document.nodes.push(target);
        const clipIds: string[] = [];
        for (const [index, duration] of [badDuration, ...goodDurations].entries()) {
          const id = `clip-${index}`;
          const clip = createNodeFlowNode(
            kind,
            { x: 0, y: 0 },
            { id, prompt: kind === "video" ? "v" : "" },
          );
          const mediaId = `m-${index}`;
          clip.media = {
            id: mediaId,
            url: `https://img.berryon.ai/${mediaId}.${kind === "video" ? "mp4" : "wav"}`,
            ...(duration !== undefined && { duration }),
          };
          document.nodes.push(clip);
          document.edges.push({ id: `e-${id}`, source: id, target: "target" });
          clipIds.push(id);
        }
        document.groups = [
          {
            id: GROUP_ID,
            title: "Group",
            nodeIds: ["target", clipIds[0] as string],
            color: "blue",
          },
        ];
        const result = plan(document);
        assert.equal(result.canRun, false);
        assert.ok(result.reasons.includes("unsupportedInputType"), JSON.stringify(result.reasons));
        assert.equal(result.reasons.includes("unknownCost"), false);
      },
    ),
    { seed: SEED + 4, numRuns: 200 },
  );
});

function hasActiveRun(plan: NodeFlowGroupExecutionPlan): boolean {
  return plan.steps.some((step) => step.runStatus === "active");
}

test("an acyclic valid group with failed or unknown steps is always recoverable in one click without re-quoting completed steps", () => {
  fc.assert(
    fc.property(
      graphArb,
      fc.array(fc.nat(9), { maxLength: 5 }),
      ({ specs, edges }, extraIndices) => {
        const { document, ids } = buildGraph(specs, edges, { allowBack: false });
        const normal = plan(document);
        if (hasActiveRun(normal)) return;
        const needsRecovery = normal.steps.some(
          (step) => step.runStatus === "failed" || step.runStatus === "unknown",
        );
        if (!needsRecovery) return;
        // Only graphs whose inputs are otherwise valid are covered by the recoverability claim.
        const blockers = normal.reasons.filter((reason) => reason !== "nodeUnknown");
        if (blockers.length > 0) return;

        const hasUnknown = normal.steps.some((step) => step.runStatus === "unknown");
        // Failed-only groups restart normally; unknown submissions need the explicit recovery.
        assert.equal(normal.canRun, !hasUnknown);

        const extraIds = extraIndices.map((idx) => (idx >= ids.length ? "ghost" : ids[idx]!));
        const recoveryIds = collectNodeFlowGroupExecutionRecoveryNodeIds(normal, extraIds);
        assert.ok(recoveryIds.length > 0);
        for (const step of normal.steps) {
          if (step.runStatus === "succeeded" || step.runStatus === "active") {
            assert.equal(recoveryIds.includes(step.nodeId), false);
          }
        }
        const recovered = plan(document, {
          retryNodeId: recoveryIds[0],
          retryNodeIds: recoveryIds,
        });
        assert.deepEqual(recovered.reasons, []);
        assert.equal(recovered.canRun, true);
        // Recovering never spends on members that are already done and total equals pending step sum.
        for (const step of recovered.steps) {
          if (step.runStatus === "succeeded") {
            assert.equal(recoveryIds.includes(step.nodeId), false);
          }
        }
        const pendingTotal = recovered.steps
          .filter((step) => step.runStatus !== "succeeded")
          .reduce((sum, step) => sum + (step.microUsd ?? 0), 0);
        assert.equal(recovered.totalMicroUsd, pendingTotal);
      },
    ),
    { seed: SEED + 5, numRuns: 400 },
  );
});

test("preview prices and resolved web and server requests agree across generated DAGs", () => {
  let checked = 0;
  fc.assert(
    fc.property(graphArb, ({ specs, edges }) => {
      const { document } = buildGraph(
        specs.map((spec) => ({ ...spec, state: "idle" as const })),
        edges,
      );
      const preview = plan(document);
      if (!preview.canRun) return;
      let total = 0;
      for (const step of preview.steps) {
        const id = crypto.randomUUID();
        const server = buildNodeFlowSubmission(document, step.nodeId, PROJECT_ID, id);
        const owner = nodeOf(document, step.nodeId);
        assert.deepEqual(server, createNodeFlowRun(document, step.nodeId, PROJECT_ID, id));
        const resolved = previewNodeFlowRequest(document, owner);
        assert.equal(resolved.microUsd, quoteNodeFlowRequest(server.request));
        assert.equal(step.microUsd, resolved.microUsd);
        total += resolved.microUsd;
        checked++;
        owner.media = {
          id,
          url: `https://img.berryon.ai/${id}.${owner.type === "image" ? "png" : "mp4"}`,
          ...(server.request.kind === "video" && { duration: server.request.input.duration }),
        };
      }
      assert.equal(total, preview.totalMicroUsd);
    }),
    { seed: SEED, numRuns: 225 },
  );
  assert.ok(checked > 100);
});
