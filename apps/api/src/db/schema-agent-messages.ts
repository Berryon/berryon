import type { AgentMessageSegment } from "@repo/shared";
import { index, json, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { projects, user } from "./schema";

export const agentMessages = pgTable(
  "agent_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // "user" | "assistant"
    content: json("content").notNull().$type<AgentMessageSegment[]>(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("agent_messages_project_created_id_idx").on(table.projectId, table.createdAt, table.id),
  ],
);
