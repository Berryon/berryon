import { MastraCompositeStore } from "@mastra/core/storage";
import { WorkflowsPG } from "@mastra/pg";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import { mastraWorkflowSnapshots } from "../../db/schema";

let storage: MastraCompositeStore | undefined;

export function getMastraQuestionStorage(): MastraCompositeStore {
  if (storage) return storage;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  storage = new MastraCompositeStore({
    id: "berryon-agent-questions",
    disableInit: true,
    domains: { workflows: new WorkflowsPG({ connectionString }) },
  });
  return storage;
}

export async function deleteMastraQuestionCheckpoint(
  runId: string,
  connection: Pick<typeof db, "delete"> = db,
) {
  await connection
    .delete(mastraWorkflowSnapshots)
    .where(
      and(
        eq(mastraWorkflowSnapshots.runId, runId),
        inArray(mastraWorkflowSnapshots.workflowName, ["agentic-loop", "executionWorkflow"]),
      ),
    );
}
