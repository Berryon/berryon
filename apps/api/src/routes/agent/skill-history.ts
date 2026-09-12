import { type AgentSkillSnapshot, agentSkillSnapshotSchema } from "@repo/shared";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { agentRuns, generationTasks } from "../../db/schema";

export async function loadSkillForSource(projectId: string, userId: string, urls: string[]) {
  if (urls.length !== 1) return undefined;
  const rows = await db
    .selectDistinct({ snapshot: agentRuns.skillSnapshot })
    .from(generationTasks)
    .innerJoin(
      agentRuns,
      sql`${agentRuns.id}::text = ${generationTasks.requestPayload}->'metadata'->'agent'->>'runId'`,
    )
    .where(
      and(
        eq(generationTasks.projectId, projectId),
        eq(generationTasks.userId, userId),
        eq(agentRuns.projectId, projectId),
        eq(agentRuns.userId, userId),
        isNull(generationTasks.deletedAt),
        sql`${generationTasks.results} @> ${JSON.stringify([{ url: urls[0] }])}::jsonb`,
      ),
    )
    .limit(2);
  const snapshots = rows.flatMap(({ snapshot }) => {
    const parsed = agentSkillSnapshotSchema.safeParse(snapshot);
    return parsed.success ? [parsed.data] : [];
  });
  const [skill] = snapshots;
  return skill && snapshots.every((item) => item.id === skill.id && item.version === skill.version)
    ? skill
    : undefined;
}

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
  const parsed = agentSkillSnapshotSchema.safeParse(run?.snapshot);
  return parsed.success && parsed.data.id === skillId ? parsed.data : undefined;
}
