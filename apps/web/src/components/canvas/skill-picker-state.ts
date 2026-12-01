import { type AgentSkillMetadata, isAgentProductSkillId } from "@repo/shared";
export function productSkillsForPicker(skills: AgentSkillMetadata[]) {
  return skills
    .filter((skill) => isAgentProductSkillId(skill.id))
    .sort((a, b) => Number(b.kind === "deliverable") - Number(a.kind === "deliverable"));
}
export type SkillPickerRowTone = "idle" | "preview" | "selected" | "selected-preview";

/** Hover, focus, and row clicks only choose what the detail pane shows. */
export function previewSkill(previewSkillId: string | undefined, skillId: string) {
  return skillId || previewSkillId;
}

/**
 * The detail pane shows the previewed skill. Confirm must bind that skill,
 * not whichever row was previously committed.
 */
export function skillShownInPreview<T extends { id: string }>(
  skills: readonly T[],
  previewSkillId: string | undefined,
): T | undefined {
  if (skills.length === 0) return undefined;
  return skills.find((skill) => skill.id === previewSkillId) ?? skills[0];
}

export function initialPreviewSkillId(
  skillIds: readonly string[],
  committedSkillId: string | null | undefined,
  currentPreviewId: string | undefined,
) {
  if (currentPreviewId && skillIds.includes(currentPreviewId)) return currentPreviewId;
  if (committedSkillId && skillIds.includes(committedSkillId)) return committedSkillId;
  return skillIds[0];
}

export function skillPickerRowTone(
  skillId: string,
  previewSkillId: string | undefined,
  committedSkillId: string | null | undefined,
): SkillPickerRowTone {
  const previewing = skillId === previewSkillId;
  const selected = Boolean(committedSkillId) && skillId === committedSkillId;
  if (selected && previewing) return "selected-preview";
  if (selected) return "selected";
  if (previewing) return "preview";
  return "idle";
}
