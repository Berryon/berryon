import { MastraCompositeStore } from "@mastra/core/storage";
import { WorkflowsPG } from "@mastra/pg";
import { and, eq, inArray } from "drizzle-orm";
import { db, getPgliteClient, isPgliteDriver } from "../../db";
import { createPgliteMastraDbClient } from "../../db/pglite-driver";
import { mastraWorkflowSnapshots } from "../../db/schema";

let storage: MastraCompositeStore | undefined;
let workflowsStore: WorkflowsPG | undefined;

export function getMastraQuestionStorage(): MastraCompositeStore {
  if (storage) return storage;
  if (isPgliteDriver()) {
    const pglite = getPgliteClient();
    if (!pglite) {
      throw new Error("PGlite client is not initialized for Mastra workflow storage");
    }
    workflowsStore = new WorkflowsPG({ client: createPgliteMastraDbClient(pglite) });
  } else {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    workflowsStore = new WorkflowsPG({ connectionString });
  }
  storage = new MastraCompositeStore({
    id: "berryon-agent-questions",
    disableInit: true,
    domains: { workflows: workflowsStore },
  });
  return storage;
}

export async function closeMastraQuestionStorage(): Promise<void> {
  const active = workflowsStore as ({ close?: () => Promise<void> } & WorkflowsPG) | undefined;
  workflowsStore = undefined;
  storage = undefined;
  await active?.close?.().catch(() => undefined);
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
