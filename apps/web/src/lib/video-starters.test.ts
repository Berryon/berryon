import assert from "node:assert/strict";
import test from "node:test";
import { nodeFlowDocumentSchema } from "@repo/shared";
import { showcase as en } from "@/locales/en/node-flow-showcase";
import { showcase as zh } from "@/locales/zh-CN/node-flow-showcase";
import { canConnectNodeFlow } from "./node-flow";
import { createVideoStarter, parseVideoStarter, VIDEO_STARTERS } from "./video-starters";

test("starter links accept only the curated identifiers", () => {
  for (const value of [null, "", "__proto__", "constructor", "https://example.test"])
    assert.equal(parseVideoStarter(value), undefined);
});
for (const key of VIDEO_STARTERS) {
  test(`the ${key} starter creates a fresh, valid, unbilled draft in either language`, () => {
    assert.equal(parseVideoStarter(key), key);
    for (const locale of [en, zh]) {
      const draft = createVideoStarter(key, locale.starters[key]);
      const copy = createVideoStarter(key, locale.starters[key]);
      nodeFlowDocumentSchema.parse(draft);
      assert.deepEqual(draft.runs, []);
      assert.equal(draft.nodes.length, 3);
      assert.equal(draft.edges.length, 2);
      assert.equal(draft.viewportInitialized, false);
      for (const node of draft.nodes) {
        assert.equal(node.media, null);
        assert.ok(!copy.nodes.some((other) => other.id === node.id));
      }
      for (const edge of draft.edges)
        assert.ok(
          canConnectNodeFlow(
            { ...draft, edges: draft.edges.filter((candidate) => candidate !== edge) },
            edge,
          ),
        );
    }
  });
}
