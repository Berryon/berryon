import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import {
  initialPreviewSkillId,
  previewSkill,
  productSkillsForPicker,
  skillPickerRowTone,
  skillShownInPreview,
} from "./skill-picker-state";

const skills = [
  { id: "photo-to-crayon", title: "Crayon" },
  { id: "ai-vintage-poster-maker", title: "Vintage poster" },
];

test("previewing a skill does not replace the committed skill", () => {
  const committedSkillId = "photo-to-crayon";
  const previewSkillId = previewSkill(committedSkillId, "ai-vintage-poster-maker");

  assert.equal(previewSkillId, "ai-vintage-poster-maker");
  assert.equal(skillPickerRowTone(committedSkillId, previewSkillId, committedSkillId), "selected");
  assert.equal(
    skillPickerRowTone("ai-vintage-poster-maker", previewSkillId, committedSkillId),
    "preview",
  );
  assert.notEqual(
    skillPickerRowTone("ai-vintage-poster-maker", previewSkillId, committedSkillId),
    "selected",
  );
});

test("confirm binds the skill currently shown in the preview", () => {
  const shown = skillShownInPreview(skills, "ai-vintage-poster-maker");

  assert.equal(shown?.id, "ai-vintage-poster-maker");
  assert.notEqual(shown?.id, skills[0]?.id);
  assert.equal(skillPickerRowTone(shown?.id ?? "", shown?.id, shown?.id), "selected-preview");
  assert.equal(skillShownInPreview(skills, "missing")?.id, "photo-to-crayon");
  assert.equal(skillShownInPreview([], "ai-vintage-poster-maker"), undefined);
});

test("opening the picker previews the committed skill before the first row", () => {
  assert.equal(
    initialPreviewSkillId(
      skills.map((skill) => skill.id),
      "ai-vintage-poster-maker",
      undefined,
    ),
    "ai-vintage-poster-maker",
  );
  assert.equal(
    initialPreviewSkillId(
      skills.map((skill) => skill.id),
      "photo-to-crayon",
      "ai-vintage-poster-maker",
    ),
    "ai-vintage-poster-maker",
  );
});

test("the confirm control stays outside the clipped preview scroller", () => {
  const source = readFileSync(resolve(import.meta.dirname, "skill-picker.tsx"), "utf8");
  const previewStart = source.indexOf("data-skill-picker-preview");
  const confirmStart = source.indexOf("data-skill-picker-confirm");

  assert.ok(previewStart >= 0);
  assert.ok(confirmStart > previewStart);
  assert.match(source.slice(previewStart, confirmStart), /overflow-y-auto/);
  assert.doesNotMatch(source.slice(previewStart, confirmStart), /chat\.skills\.useSkill/);
  assert.match(source.slice(confirmStart), /chat\.skills\.useSkill/);
  assert.match(source, /aria-pressed=\{committed\}/);
  assert.match(source, /min-h-0/);
  assert.doesNotMatch(source, /md:overflow-hidden/);
});

test("deliverables appear first and unsupported server catalog entries stay hidden", () => {
  const input = ["photo-to-crayon", "unknown", "logo-brand-board"].map((id) => ({
    id,
    title: id,
    description: id,
    version: "1",
    kind: id === "logo-brand-board" ? ("deliverable" as const) : ("effect" as const),
  }));
  assert.deepEqual(
    productSkillsForPicker(input).map((skill) => skill.id),
    ["logo-brand-board", "photo-to-crayon"],
  );
});
