import {
  type AgentMessageSegment,
  extractImageTaskPayload,
  extractVideoTaskPayload,
  type GenerationTaskSummary,
} from "@repo/shared";
import { readGenerationBinding } from "@/lib/generation-binding";
import type { PersistedAgentMessage } from "@/stores/agent-store-types";

type DirectGenerationReferenceItem = Extract<
  AgentMessageSegment,
  { type: "references" }
>["items"][number];

interface DirectGenerationDetails {
  aspectRatio?: string;
  prompt?: string;
  references: DirectGenerationReferenceItem[];
}

function toReferenceItems(
  taskId: string,
  urls: readonly string[],
): DirectGenerationReferenceItem[] {
  return urls.map((url, index) => ({
    id: `direct-generation:${taskId}:reference:${index}`,
    source: "attached",
    mediaType: "image",
    url,
  }));
}

interface GenerationResultShape {
  id: string;
  type: string;
  meta: unknown;
}

export function findGenerationResultShapeId(
  shapes: readonly GenerationResultShape[],
  taskId: string,
  mediaId: string,
  outputIndex: number,
): string | null {
  for (const shape of shapes) {
    if (shape.type !== "image") continue;
    const binding = readGenerationBinding(shape.meta);
    if (
      binding?.taskId === taskId &&
      (binding.mediaId === mediaId ||
        (binding.mediaId === undefined && binding.outputIndex === outputIndex))
    ) {
      return shape.id;
    }

    if (!shape.meta || typeof shape.meta !== "object" || Array.isArray(shape.meta)) continue;
    const meta = shape.meta as Record<string, unknown>;
    if (meta.taskId === taskId && meta.imageId === mediaId) return shape.id;
  }
  return null;
}

export function getDirectGenerationDetails(
  task: GenerationTaskSummary,
): DirectGenerationDetails | null {
  try {
    if (task.source !== "ui") return null;
    if (task.type === "video_generate") {
      const tagged = extractVideoTaskPayload(task.requestPayload);
      return {
        aspectRatio: tagged.payload.aspectRatio,
        prompt: tagged.payload.prompt,
        references: toReferenceItems(task.id, [
          ...(tagged.payload.referenceImages ?? []),
          ...(tagged.payload.startImage ? [tagged.payload.startImage] : []),
          ...(tagged.payload.endImage ? [tagged.payload.endImage] : []),
        ]),
      };
    }
    if (task.type !== "image_generate") return null;
    const tagged = extractImageTaskPayload(task.requestPayload);
    if (tagged.operation !== "generate") return null;
    return {
      aspectRatio: tagged.payload.aspectRatio,
      prompt: tagged.payload.prompt,
      references: toReferenceItems(task.id, tagged.payload.referenceImages ?? []),
    };
  } catch {
    return null;
  }
}

export function toDirectGenerationMessages(
  tasks: readonly GenerationTaskSummary[],
  canvasPrompts: ReadonlyMap<string, string> = new Map(),
): PersistedAgentMessage[] {
  const messages: PersistedAgentMessage[] = [];

  for (const task of tasks) {
    const details = getDirectGenerationDetails(task);
    if (!details) continue;
    const userPrompt = canvasPrompts.get(task.id)?.trim() || details.prompt?.trim();
    const providerPrompt = details.prompt?.trim();
    const mode = task.type === "video_generate" ? "video" : "image";
    const createdAt = Date.parse(task.createdAt);
    const assistantCreatedAt = Number.isNaN(createdAt)
      ? task.createdAt
      : new Date(createdAt + 1).toISOString();

    const userContent: AgentMessageSegment[] = [];
    if (details.references.length > 0) {
      userContent.push({ type: "references", items: details.references });
    }
    if (userPrompt) userContent.push({ type: "text", content: userPrompt });
    if (userContent.length > 0) {
      messages.push({
        id: `direct-generation:${task.id}:user`,
        role: "user",
        mode,
        content: userContent,
        createdAt: task.createdAt,
      });
    }
    messages.push({
      id: `direct-generation:${task.id}:assistant`,
      role: "assistant",
      mode,
      content: [
        {
          type: "generation_task",
          taskId: task.id,
          mediaType: mode,
          status: task.status,
          prompt: providerPrompt,
          aspectRatio: details.aspectRatio,
          results: task.results ?? undefined,
          ...(task.errorCode ? { errorCode: task.errorCode } : {}),
        },
      ],
      createdAt: assistantCreatedAt,
    });
  }

  return messages;
}

export function mergeProjectActivityMessages(
  ...groups: readonly PersistedAgentMessage[][]
): PersistedAgentMessage[] {
  const messages = new Map<string, PersistedAgentMessage>();
  for (const group of groups) {
    for (const message of group) messages.set(message.id, message);
  }
  return [...messages.values()].sort((left, right) => {
    const timeDifference = Date.parse(left.createdAt) - Date.parse(right.createdAt);
    return timeDifference || left.id.localeCompare(right.id);
  });
}

export function collectCanvasTaskPrompts(
  shapes: readonly { meta: unknown }[],
): ReadonlyMap<string, string> {
  const prompts = new Map<string, string>();
  for (const shape of shapes) {
    if (!shape.meta || typeof shape.meta !== "object" || Array.isArray(shape.meta)) continue;
    const meta = shape.meta as Record<string, unknown>;
    const taskId = readGenerationBinding(meta)?.taskId ?? meta.taskId;
    if (typeof taskId === "string" && typeof meta.prompt === "string") {
      prompts.set(taskId, meta.prompt);
    }
  }
  return prompts;
}
