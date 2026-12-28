import assert from "node:assert/strict";
import test from "node:test";
import type { NodeFlowPromptPart } from "@repo/shared";
import fc from "fast-check";
import { decodeFlowAgentPrompt, encodeFlowAgentPrompt } from "./node-flow-agent-prompt";

const part: fc.Arbitrary<NodeFlowPromptPart> = fc.oneof(
  fc.record({
    type: fc.constant("text" as const),
    text: fc.string({ maxLength: 12 }).filter((text) => !/[[\]]/.test(text)),
  }),
  fc.record({ type: fc.constant("reference" as const), nodeId: fc.constantFrom("a", "b") }),
  fc.record({ type: fc.constant("image-slot" as const), number: fc.integer({ min: 1, max: 9 }) }),
);
const references = (parts: readonly NodeFlowPromptPart[]) =>
  parts.filter((item) => item.type !== "text");
const text = (parts: readonly NodeFlowPromptPart[]) =>
  parts.map((item) => (item.type === "text" ? item.text : "|")).join("");

test("an unchanged prompt round-trips with every reference in place", () => {
  fc.assert(
    fc.property(fc.array(part, { maxLength: 12 }), (promptParts) => {
      fc.pre(references(promptParts).length > 0);
      const draft = { prompt: "", promptParts };
      const decoded = decodeFlowAgentPrompt(encodeFlowAgentPrompt(draft), draft);
      assert.ok(decoded);
      assert.deepEqual(references(decoded), references(promptParts));
      assert.equal(text(decoded), text(promptParts));
    }),
  );
});

test("markers are ordinary text when the prompt has no references", () => {
  const draft = { prompt: "A sign reading [[1]]" };
  assert.equal(encodeFlowAgentPrompt(draft), draft.prompt);
  assert.equal(decodeFlowAgentPrompt("A sign reading [[2]]", draft), undefined);
});
