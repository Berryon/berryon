import assert from "node:assert/strict";
import test from "node:test";
import { normalizeBrandBrief } from "@/lib/brand-brief";
import { createBrandKitEditorBrief, prepareBrandKitContent } from "@/pages/brand-kits/model";
import { joinLines, splitLines } from "./brand-form-controls";

test("typing tone keeps whitespace until either brand form saves", () => {
  const draft = createBrandKitEditorBrief();
  draft.identity.name = "Example";
  let typed = "";
  for (const key of " calm voice \n\nbold  \n") {
    typed += key;
    draft.voice.tone = splitLines(joinLines(draft.voice.tone) + key);
    assert.equal(joinLines(draft.voice.tone), typed);
  }
  const tones = ["calm voice", "bold"];
  assert.deepEqual(prepareBrandKitContent(draft)?.voice.tone, tones);
  assert.deepEqual(normalizeBrandBrief(draft)?.voice.tone, tones);
});
