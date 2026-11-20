import {
  type KlingLongImageLength,
  type KlingLongImageOptions,
  type KlingLongImageRole,
  type KlingLongImageSkill,
  klingLongImageReferenceIssue,
  klingLongImageRequestIssue,
  klingWebpageRoles,
} from "@repo/shared";
import { i18n } from "@/i18n";

export function klingLongImageErrorMessage(code: string): string {
  return i18n.t(`canvas:errors.klingLongImage.${code}`, { defaultValue: code });
}

export function buildKlingLongImageFields(input: {
  prompt: string;
  imageSize: string;
  skill: KlingLongImageSkill;
  length: KlingLongImageLength;
  singleRole: KlingLongImageRole;
  referenceImages: string[];
}):
  | { ok: true; longImage: KlingLongImageOptions; referenceImages: string[] | undefined }
  | { ok: false; message: string } {
  const webpageRoles =
    input.skill === "webpage"
      ? klingWebpageRoles(input.referenceImages.length, input.singleRole)
      : undefined;
  const longImage: KlingLongImageOptions = {
    skill: input.skill,
    ...(input.skill === "ecommerce" ? { length: input.length } : {}),
    ...(webpageRoles ? { webpageRoles } : {}),
  };
  const problem = klingLongImageRequestIssue({
    model: "kling-v4-long-image",
    prompt: input.prompt,
    imageSize: input.imageSize,
    numberOfImages: 1,
    aspectRatio: "1:1",
    referenceImages: input.referenceImages,
    longImage,
  });
  if (problem) return { ok: false, message: klingLongImageErrorMessage(problem.code) };
  return {
    ok: true,
    longImage,
    referenceImages: input.referenceImages.length > 0 ? input.referenceImages : undefined,
  };
}

export function klingLongImageFileIssue(input: {
  mimeType?: string;
  fileSize?: number;
  width?: number;
  height?: number;
}): string | null {
  const problem = klingLongImageReferenceIssue(input);
  return problem ? klingLongImageErrorMessage(problem.code) : null;
}
