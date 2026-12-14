import assert from "node:assert/strict";
import test from "node:test";
import { quoteTtsMicroUsd } from "@repo/shared";
import {
  listNodeFlowTtsModels,
  nodeFlowTtsTextLimit,
  quoteNodeFlowTtsMicroUsd,
} from "./node-flow-tts.ts";

test("quotes the shared per-character charge for every offered model", () => {
  for (const model of listNodeFlowTtsModels()) {
    const length = Math.min(250, nodeFlowTtsTextLimit(model.id));
    assert.equal(
      quoteNodeFlowTtsMicroUsd(model.id, length),
      quoteTtsMicroUsd({ modelId: model.id, textLength: length }).microUsd,
    );
  }
});

test("an empty or invalid script has no quote", () => {
  assert.equal(quoteNodeFlowTtsMicroUsd("kokoro", 0), null);
  assert.equal(quoteNodeFlowTtsMicroUsd("kokoro", -3), null);
  assert.equal(quoteNodeFlowTtsMicroUsd("kokoro", Number.NaN), null);
});

test("a longer script never costs less than a shorter one", () => {
  const short = quoteNodeFlowTtsMicroUsd("elevenlabs-v4", 50) ?? 0;
  const long = quoteNodeFlowTtsMicroUsd("elevenlabs-v4", 500) ?? 0;
  assert.ok(long >= short && short > 0);
});
