import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type FlowAgentOperation,
  type NodeFlowDocument,
} from "@repo/shared";
import fc from "fast-check";
import { applyFlowAgentOperationsToDocument } from "./node-flow-agent-plan";
import { getNodeFlowNodeRect, settleNodeFlowLayout } from "./node-flow-placement";
import { tidyNodeFlowDocument } from "./node-flow-tidy";

const side = fc.integer({ min: 64, max: 4096 });
interface Step {
  nodeType: "text" | "image" | "video" | "audio";
  text: string;
  column?: number;
  row?: number;
  aspectRatio?: string;
  parent: number;
}
const step: fc.Arbitrary<Step> = fc.record({
  nodeType: fc.constantFrom("text", "image", "video", "audio"),
  text: fc.string({ maxLength: 600 }),
  column: fc.option(fc.integer({ min: 0, max: 4 }), { nil: undefined }),
  row: fc.option(fc.integer({ min: 0, max: 6 }), { nil: undefined }),
  aspectRatio: fc.constantFrom("16:9", "9:16", undefined),
  parent: fc.nat(),
});
const build = fc.array(step, { minLength: 1, maxLength: 9 });
const results = fc.array(fc.record({ pick: fc.nat(), width: side, height: side }), {
  maxLength: 14,
});

function agentBuild(document: NodeFlowDocument, steps: readonly Step[]) {
  const operations = steps.flatMap(
    ({ nodeType, text, column, row, aspectRatio, parent }, index): FlowAgentOperation[] => {
      const media = nodeType === "image" || nodeType === "video";
      return [
        {
          type: "add_node",
          refId: `n${index}`,
          nodeType,
          ...(nodeType === "text" ? { text } : { prompt: "A cup of coffee" }),
          ...(column !== undefined && { column }),
          ...(row !== undefined && { row }),
          ...(media && aspectRatio && { settings: { aspectRatio } }),
        },
        ...(index > 0
          ? [{ type: "connect", source: `n${parent % index}`, target: `n${index}` } as const]
          : []),
      ];
    },
  );
  return applyFlowAgentOperationsToDocument(document, operations).document;
}

function assertNoOverlap(document: NodeFlowDocument, message: string) {
  const rects = document.nodes.map(getNodeFlowNodeRect);
  for (const [index, a] of rects.entries())
    for (const b of rects.slice(index + 1))
      assert.ok(
        a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y,
        `${message}: ${JSON.stringify([a, b])}`,
      );
}

test("no two nodes the Agent placed overlap, before or after every result arrives", () => {
  fc.assert(
    fc.property(build, build, results, (first, second, arrivals) => {
      let document = agentBuild(createNodeFlowDocument(), first);
      document = agentBuild(document, second);
      assert.ok(document.nodes.length >= first.length);
      assertNoOverlap(document, "after the build");
      const media = document.nodes.filter((node) => node.type === "image" || node.type === "video");
      for (const { pick, width, height } of media.length ? arrivals : []) {
        const id = media[pick % media.length]!.id;
        const before = document;
        document = settleNodeFlowLayout(before, {
          ...before,
          nodes: before.nodes.map((node) => {
            if (node.id !== id) return node;
            const { size: _size, ...rest } = node;
            return { ...rest, media: { id, url: "https://img.berryon.ai/result", width, height } };
          }),
        });
        assertNoOverlap(document, "after a result");
      }
    }),
    { numRuns: 300 },
  );
});

test("a result never moves another node further than its own growth", () => {
  const spot = fc.record({
    x: fc.integer({ min: 0, max: 900 }),
    y: fc.integer({ min: 0, max: 2500 }),
  });
  fc.assert(
    fc.property(
      fc.array(spot, { minLength: 2, maxLength: 12 }),
      side,
      side,
      (spots, width, height) => {
        const built = agentBuild(
          createNodeFlowDocument(),
          spots.map(() => ({
            nodeType: "image" as const,
            text: "",
            column: undefined,
            row: undefined,
            aspectRatio: undefined,
            parent: 0,
          })),
        );
        const before = {
          ...built,
          nodes: built.nodes.map((node, index) => ({ ...node, position: spots[index]! })),
        };
        const [owner] = before.nodes;
        const after = settleNodeFlowLayout(before, {
          ...before,
          nodes: before.nodes.map((node) =>
            node === owner
              ? { ...node, media: { id: "m", url: "https://img.berryon.ai/result", width, height } }
              : node,
          ),
        });
        const growth = Math.max(
          0,
          getNodeFlowNodeRect(after.nodes[0]!).height - getNodeFlowNodeRect(owner!).height,
        );
        for (const [index, node] of after.nodes.entries()) {
          const shift = node.position.y - before.nodes[index]!.position.y;
          assert.equal(node.position.x, before.nodes[index]!.position.x);
          assert.ok(shift >= 0 && shift <= growth, `moved ${shift} for a growth of ${growth}`);
        }
      },
    ),
    { numRuns: 300 },
  );
});

test("Tidy up separates any canvas, reads left to right and has nothing left to do", () => {
  const spot = fc.record({
    x: fc.integer({ min: -900, max: 900 }),
    y: fc.integer({ min: -900, max: 900 }),
  });
  fc.assert(
    fc.property(build, fc.array(spot, { minLength: 9, maxLength: 9 }), (steps, spots) => {
      const built = agentBuild(createNodeFlowDocument(), steps);
      const messy = {
        ...built,
        nodes: built.nodes.map((node, index) => ({ ...node, position: spots[index]! })),
      };
      const tidy = tidyNodeFlowDocument(messy);
      assertNoOverlap(tidy, "after Tidy up");
      const x = new Map(tidy.nodes.map((node) => [node.id, node.position.x]));
      for (const edge of tidy.edges) assert.ok(x.get(edge.source)! < x.get(edge.target)!);
      assert.equal(tidyNodeFlowDocument(tidy), tidy);
    }),
    { numRuns: 200 },
  );
});
