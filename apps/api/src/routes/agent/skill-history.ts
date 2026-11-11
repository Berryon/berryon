import { type AgentSkillSnapshot, agentSkillSnapshotSchema } from "@repo/shared";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { agentRunInputs, agentRuns } from "../../db/schema";
import { getProductSkillDefinition } from "./skill-registry";

export async function recordAgentSkillUsage(
  runId: string,
  userId: string,
  skill: AgentSkillSnapshot,
) {
  await db
    .update(agentRuns)
    .set({ skillSnapshot: skill, selectedSkillId: skill.id })
    .where(
      and(eq(agentRuns.id, runId), eq(agentRuns.userId, userId), isNull(agentRuns.skillSnapshot)),
    );
  const [run] = await db
    .select({ snapshot: agentRuns.skillSnapshot })
    .from(agentRuns)
    .where(and(eq(agentRuns.id, runId), eq(agentRuns.userId, userId)));
  if (run?.snapshot?.id !== skill.id || run.snapshot.version !== skill.version) {
    throw new Error("This run already uses a different Skill version or is no longer available");
  }
}

export async function loadAgentSkillVersion(
  projectId: string,
  userId: string,
  skillId: string,
  version: string,
) {
  const current = getProductSkillDefinition(skillId);
  if (current?.version === version) return current;
  const [run] = await db
    .select({ snapshot: agentRuns.skillSnapshot })
    .from(agentRuns)
    .where(
      and(
        eq(agentRuns.projectId, projectId),
        eq(agentRuns.userId, userId),
        eq(agentRuns.selectedSkillId, skillId),
        sql`${agentRuns.skillSnapshot}->>'version' = ${version}`,
      ),
    )
    .limit(1);
  let snapshot = run?.snapshot;
  if (!snapshot) {
    const [input] = await db
      .select({ snapshot: agentRunInputs.skillSnapshot })
      .from(agentRunInputs)
      .where(
        and(
          eq(agentRunInputs.projectId, projectId),
          eq(agentRunInputs.userId, userId),
          sql`${agentRunInputs.skillSnapshot}->>'id' = ${skillId}`,
          sql`${agentRunInputs.skillSnapshot}->>'version' = ${version}`,
        ),
      )
      .limit(1);
    snapshot = input?.snapshot;
  }
  const parsed = agentSkillSnapshotSchema.safeParse(snapshot);
  return parsed.success && parsed.data.id === skillId ? parsed.data : undefined;
}
