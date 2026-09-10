import assert from "node:assert/strict";
import test from "node:test";
import { isGpt25LaunchActive } from "../../marketing/data/gpt-image-25";
import { createGpt25TrialDraft } from "./gpt25-launch";

test("launch cards and badges expire on their separate release windows", () => {
  const release = Date.parse("2026-09-10T00:00:00+08:00");
  assert.equal(isGpt25LaunchActive(14, release - 1), false);
  assert.equal(isGpt25LaunchActive(14, release), true);
  assert.equal(isGpt25LaunchActive(14, release + 14 * 86_400_000), false);
  assert.equal(isGpt25LaunchActive(30, release + 14 * 86_400_000), true);
  assert.equal(isGpt25LaunchActive(30, release + 30 * 86_400_000), false);
});

test("the trial prepares a current Flare sketch reference without submitting a paid generation", () => {
  const draft = createGpt25TrialDraft();
  assert.equal(draft.params.currentModel.id, "gpt-image-2.5-flare");
  assert.equal(draft.params.quality, "medium");
  assert.equal(draft.params.aspectRatio, "1:1");
  assert.equal(draft.referenceImages?.length, 1);
  assert.match(draft.referenceImages?.[0] ?? "", /^https:\/\/img\.berryon\.art\/marketing\//);
  assert.match(draft.prompt, /rough sketch/);
  assert.equal(draft.autoSubmit, false);
});
