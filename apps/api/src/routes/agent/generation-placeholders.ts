import type { AgentContextInput, AgentContextShape } from "@repo/shared";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db";
import { generationTasks } from "../../db/schema";
import { normalizeGenerationTaskResults } from "../../lib/generation-task-result-compat";

function pendingTask(shape: AgentContextShape) {
  const props = shape.props;
  if (shape.type !== "image" || props?.source !== "generating" || props.mediaType === "video")
    return;
  const id = z.guid().safeParse(props.generationTaskId);
  if (id.success) return id.data;
}

export async function resolveGenerationPlaceholders(
  context: AgentContextInput,
  projectId: string,
  userId: string,
  database: Pick<typeof db, "select"> = db,
): Promise<AgentContextInput> {
  const ids = new Set(context.shapes.map(pendingTask).filter((id) => id !== undefined));
  if (!ids.size) return context;
  const rows = await database
    .select({ id: generationTasks.id, results: generationTasks.results })
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, userId),
        eq(generationTasks.projectId, projectId),
        eq(generationTasks.status, "succeeded"),
        isNull(generationTasks.deletedAt),
        inArray(generationTasks.id, [...ids]),
      ),
    );
  const byTask = new Map(rows.map((row) => [row.id, normalizeGenerationTaskResults(row.results)]));
  return {
    ...context,
    shapes: context.shapes.map((shape) => {
      const task = pendingTask(shape);
      if (!task) return shape;
      const results = byTask.get(task);
      const index = shape.props?.outputIndex ?? (results?.length === 1 ? 0 : undefined);
      if (typeof index !== "number" || !Number.isInteger(index)) return shape;
      const result = results?.[index];
      if (result?.mediaType !== "image") return shape;
      return {
        ...shape,
        props: {
          ...shape.props,
          source: "ai-generated",
          assetUrl: result.url,
          ...(result.width && { originalWidth: result.width }),
          ...(result.height && { originalHeight: result.height }),
        },
      };
    }),
  };
}
