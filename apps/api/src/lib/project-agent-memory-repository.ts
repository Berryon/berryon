import { and, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { db } from "../db";
import type * as schema from "../db/schema";
import {
  type ProjectAgentMemoryContent,
  projectAgentMemories,
  projectAgentMemoryContentSchema,
} from "../db/schema-project-agent-memories";

export { projectAgentMemoryContentSchema };
export type { ProjectAgentMemoryContent };

type Database = PostgresJsDatabase<typeof schema>;

export type ProjectAgentMemoryRecord = typeof projectAgentMemories.$inferSelect;

export interface ProjectAgentMemoryUpsertInput {
  projectId: string;
  content: ProjectAgentMemoryContent;
  updatedThroughMessageId: string | null;
  expectedRevision: number;
  now?: Date;
}

export class ProjectAgentMemoryRepository {
  constructor(private readonly database: Database = db) {}

  async read(projectId: string): Promise<ProjectAgentMemoryRecord | null> {
    const [memory] = await this.database
      .select()
      .from(projectAgentMemories)
      .where(eq(projectAgentMemories.projectId, projectId));
    return memory ?? null;
  }

  async upsert(input: ProjectAgentMemoryUpsertInput): Promise<ProjectAgentMemoryRecord | null> {
    const now = input.now ?? new Date();
    const content = projectAgentMemoryContentSchema.parse(input.content);
    if (input.expectedRevision === 0) {
      const [memory] = await this.database
        .insert(projectAgentMemories)
        .values({
          projectId: input.projectId,
          content,
          updatedThroughMessageId: input.updatedThroughMessageId,
          revision: 1,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({ target: projectAgentMemories.projectId })
        .returning();
      return memory ?? null;
    }

    const [memory] = await this.database
      .update(projectAgentMemories)
      .set({
        content,
        updatedThroughMessageId: input.updatedThroughMessageId,
        revision: sql`${projectAgentMemories.revision} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(projectAgentMemories.projectId, input.projectId),
          eq(projectAgentMemories.revision, input.expectedRevision),
        ),
      )
      .returning();
    return memory ?? null;
  }
}
