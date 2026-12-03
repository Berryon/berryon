import { z } from "zod";
import { mediaKeyFromUrl } from "../media-location";
import { isAgentEffectSkillId, type SkillInputRole, skillImageMediaTypes } from "./agent-skills";

const photoStyles = new Set([
  "retro-geometric-poster-maker",
  "big-head-photo-maker",
  "ai-80s-style",
]);
export function styleSkillInputs(id: string | undefined): SkillInputRole[] {
  if (!isAgentEffectSkillId(id)) return [];
  const required = photoStyles.has(id);
  const photo: SkillInputRole = {
    key: "photo",
    kind: "image",
    label: { en: "Source photo", "zh-CN": "原图" },
    min: required ? 1 : 0,
    max: required ? 1 : 14,
    mediaTypes: [...skillImageMediaTypes],
  };
  if (required) return [photo];
  return [
    photo,
    {
      key: "subject",
      kind: "text",
      label: { en: "Subject", "zh-CN": "主题" },
      min: 0,
      max: 1,
      maxLength: 10000,
    },
  ];
}

export type SkillImageInput = { resource: string; mediaType: string };
export type SkillInputValues = Readonly<Record<string, readonly (string | SkillImageInput)[]>>;

// Image strings are already-resolved image references on the legacy style path. Typed
// deliverable bindings carry verified MIME metadata for narrower constraints such as PNG.
export function validateSkillInputs(inputs: readonly SkillInputRole[], values: SkillInputValues) {
  const issues: { role: string; reason: "missing" | "ambiguous" | "invalid" }[] = [];
  for (const role of inputs) {
    const distinct = new Set<string>();
    let invalid = false;
    let count = 0;
    for (const value of values[role.key] ?? []) {
      const raw = typeof value === "string" ? value.trim() : value.resource.trim();
      if (!raw || (role.kind === "text" && /^[.…]+$/.test(raw))) continue;
      count++;
      if (role.kind === "image") {
        if (
          typeof value === "string" &&
          !skillImageMediaTypes.every((type) => role.mediaTypes.includes(type))
        )
          invalid = true;
        if (typeof value !== "string" && !role.mediaTypes.some((type) => type === value.mediaType))
          invalid = true;
        distinct.add(mediaKeyFromUrl(raw) ?? raw);
      } else {
        if (
          typeof value !== "string" ||
          (role.kind === "text" && raw.length > role.maxLength) ||
          (role.kind === "color" && !/^#[\da-f]{6}$/i.test(raw)) ||
          (role.kind === "date" && !z.iso.date().safeParse(raw).success)
        )
          invalid = true;
        distinct.add(raw);
      }
    }
    if (role.kind === "image" || (role.kind === "text" && role.distinct)) count = distinct.size;
    if (invalid) issues.push({ role: role.key, reason: "invalid" });
    else if (count < role.min) issues.push({ role: role.key, reason: "missing" });
    else if (count > role.max) issues.push({ role: role.key, reason: "ambiguous" });
  }
  return issues;
}

export function skillSubmissionIssues(
  inputs: readonly SkillInputRole[],
  message: string,
  photos: readonly string[],
) {
  if (!isSkillCreationRequest(message)) return [];
  const imageRoles = inputs.filter((role) => role.kind === "image");
  const values: SkillInputValues = imageRoles.length === 1 ? { [imageRoles[0]!.key]: photos } : {};
  return validateSkillInputs(inputs, values);
}

// Free-text briefs, including a bare chip, request creation. Recognize discussion and
// questions without requiring an upload; native tool calls still validate independently.
export function isSkillCreationRequest(text: string) {
  const brief = text.trim();
  if (!brief) return true;
  if (
    /^(?:move|resize|align|arrange|group|ungroup|reposition|rename|delete)\b/i.test(brief) ||
    /^(?:移动|挪动|对齐|重命名|调整布局|删除|编组|取消编组)/u.test(brief)
  )
    return false;
  if (
    /\b(?:explain|discuss|without generating|do not generate|don't generate|no images yet)\b/i.test(
      brief,
    ) ||
    /(?:讨论|解释|先聊|先别|不要生成|不生成|不出图|想了解)/u.test(brief)
  )
    return false;
  if (
    /^(?:can|could|would) you (?:please )?(?:make|create|generate|draw|apply|turn|render|paint|convert)\b/i.test(
      brief,
    )
  )
    return true;
  return !(
    /^(?:how|why|what|which|when|where|is|are|does|do you|can i|tell me|describe)\b/i.test(brief) ||
    /^(?:如何|怎么|为什么|介绍|什么|能否介绍)/u.test(brief) ||
    /[?？]$/.test(brief)
  );
}
