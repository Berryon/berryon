import {
  type KlingLongImageLength,
  type KlingLongImageOptions,
  type KlingLongImageRole,
  klingWebpageRoles,
} from "@repo/shared";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";

export function agentKlingLongImageOptions(
  input: {
    longImageSkill?: string;
    longImageLength?: string;
    longImageWebpageRole?: string;
  },
  referenceImages: readonly string[],
): KlingLongImageOptions {
  if (input.longImageSkill !== "ecommerce" && input.longImageSkill !== "webpage") {
    throw new GenerationTaskSubmissionError(
      "Choose ecommerce or webpage for Kling Image 4.0 Long Image.",
      400,
      "KLING_LONG_IMAGE_SKILL",
    );
  }
  if (input.longImageSkill === "ecommerce") {
    const length = input.longImageLength ?? "medium";
    if (length !== "short" && length !== "medium" && length !== "long") {
      throw new GenerationTaskSubmissionError(
        "Ecommerce length must be short, medium, or long.",
        400,
        "KLING_LONG_IMAGE_LENGTH",
      );
    }
    return { skill: "ecommerce", length: length as KlingLongImageLength };
  }
  const singleRole: KlingLongImageRole =
    input.longImageWebpageRole === "subject" ? "subject" : "style";
  return {
    skill: "webpage",
    webpageRoles: klingWebpageRoles(referenceImages.length, singleRole),
  };
}
