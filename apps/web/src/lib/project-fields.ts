import { PROJECT_DESCRIPTION_MAX_LENGTH } from "@repo/shared";

export function createProjectDescriptionPreview(prompt: string): string | undefined {
  const description = prompt.trim().slice(0, PROJECT_DESCRIPTION_MAX_LENGTH);
  return description || undefined;
}
