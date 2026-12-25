import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import {
  createDefaultGenerationParams,
  createPendingGenerationDraft,
  shouldAutoSubmitPendingGenerationDraft,
} from "./generation-params";

test("a skill without a brief or reference never submits on canvas hydration", () => {
  fc.assert(
    fc.property(
      fc.constantFrom("retro-duotone-print", "photo-to-crayon", "game-camera"),
      fc.array(fc.constantFrom(" ", "\t", "\n", "　")),
      (skillId, spaces) => {
        const draft = createPendingGenerationDraft(
          spaces.join(""),
          createDefaultGenerationParams(),
        );
        draft.mode = "agent";
        draft.skill = { skillId, title: skillId };
        assert.equal(shouldAutoSubmitPendingGenerationDraft(draft), false);
      },
    ),
  );
});
