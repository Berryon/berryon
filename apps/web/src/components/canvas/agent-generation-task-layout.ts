import type { AgentMessageGenerationTaskSegment } from "@repo/shared";

type AgentGenerationTaskResult = NonNullable<AgentMessageGenerationTaskSegment["results"]>[number];

function parseAspectRatio(value: string | undefined): string | null {
  if (!value) return null;

  const match = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(value.trim());
  if (!match) return null;

  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }

  return `${width} / ${height}`;
}

export function getAgentTaskFallbackAspectRatio(
  task: Pick<AgentMessageGenerationTaskSegment, "aspectRatio" | "mediaType">,
): string {
  return parseAspectRatio(task.aspectRatio) ?? (task.mediaType === "video" ? "16 / 9" : "1 / 1");
}

export function getAgentTaskResultAspectRatio(
  result: AgentGenerationTaskResult,
  task: Pick<AgentMessageGenerationTaskSegment, "aspectRatio" | "mediaType">,
): string {
  if (result.width && result.height) {
    return `${result.width} / ${result.height}`;
  }

  return getAgentTaskFallbackAspectRatio({
    aspectRatio: task.aspectRatio,
    mediaType: result.mediaType === "video" ? "video" : task.mediaType,
  });
}

export function getAgentTaskResultGridClass(resultCount: number): string {
  if (resultCount <= 1) return "space-y-2";
  return "grid grid-cols-2 gap-2";
}

export function getAgentTaskResultTileClass(resultCount: number, resultIndex: number): string {
  if (resultCount === 3 && resultIndex === 0) return "col-span-2";
  return "";
}
