import { strict as assert } from "node:assert";
import { test } from "node:test";
import { PROJECT_DESCRIPTION_MAX_LENGTH } from "@repo/shared";
import { createProjectDescriptionPreview } from "./project-fields";

test("createProjectDescriptionPreview keeps project metadata within API limits", () => {
  const longPrompt = "a".repeat(PROJECT_DESCRIPTION_MAX_LENGTH + 200);

  assert.equal(createProjectDescriptionPreview(longPrompt)?.length, PROJECT_DESCRIPTION_MAX_LENGTH);
});

test("createProjectDescriptionPreview returns undefined for blank prompts", () => {
  assert.equal(createProjectDescriptionPreview("   "), undefined);
});
