import { type ChatComposerMode, chatComposerModeSchema } from "@repo/shared";

export function resolveProjectComposerMode(
  projectId: string,
  stored: string | null,
  creationDefault?: ChatComposerMode | null,
): ChatComposerMode {
  try {
    const parsed = chatComposerModeSchema.safeParse(
      stored ? JSON.parse(stored)?.[projectId] : undefined,
    );
    if (parsed.success) return parsed.data;
  } catch {
    /* A corrupt preference must not change the project's creation default. */
  }
  return creationDefault ?? "generate-image";
}
