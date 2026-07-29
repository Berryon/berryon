import { foreignKey, integer, jsonb, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import { z } from "zod";
import { projects } from "./schema";
import { agentMessages } from "./schema-agent-messages";

const memoryItemSchema = z.string().max(300);

export const projectAgentMemoryContentSchema = z
  .object({
    summary: z.string().max(2000),
    decisions: z.array(memoryItemSchema).max(20),
    constraints: z.array(memoryItemSchema).max(20),
    openLoops: z.array(memoryItemSchema).max(20),
  })
  .strict();

export type ProjectAgentMemoryContent = z.infer<typeof projectAgentMemoryContentSchema>;

export const projectAgentMemories = pgTable(
  "project_agent_memories",
  {
    projectId: uuid("project_id")
      .primaryKey()
      .references(() => projects.id, { onDelete: "cascade" }),
    content: jsonb("content").$type<ProjectAgentMemoryContent>().notNull(),
    updatedThroughMessageId: uuid("updated_through_message_id"),
    revision: integer("revision").notNull().default(1),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "project_agent_memories_message_fk",
      columns: [table.updatedThroughMessageId],
      foreignColumns: [agentMessages.id],
    }).onDelete("set null"),
  ],
);
