import { type HealthReview, type HealthUpdate, isOfficialSkillId } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../db";
import {
  agentIssueHistory,
  agentRuns,
  agentIssues as issues,
  agentIssueOccurrences as occurrences,
} from "../db/schema";
import { detectHealthSignals, usableHealthRun } from "./agent-health-signals";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Issue = typeof issues.$inferSelect;
type Result =
  | "HEALTH_CONFLICT"
  | "HEALTH_NOT_FOUND"
  | "HEALTH_INVALID_RELEASE"
  | "HEALTH_INVALID_PASS"
  | "HEALTH_RECURRENCE"
  | "ok";

async function getIssue(tx: Tx, id: string) {
  const [issue] = await tx.select().from(issues).where(eq(issues.id, id)).for("update");
  return issue;
}

async function save(
  tx: Tx,
  issue: Issue,
  actorId: string | null,
  action: string,
  runId: string | null,
  changes: Partial<HealthUpdate> = {},
) {
  const { status = issue.status, pr = issue.pr, fixVersion = issue.fixVersion } = changes;
  const deployedAt =
    changes.deployedAt === undefined
      ? issue.deployedAt
      : changes.deployedAt
        ? new Date(changes.deployedAt)
        : null;
  await tx
    .update(issues)
    .set({
      status,
      pr,
      fixVersion,
      deployedAt,
      updatedAt: new Date(),
      revision: issue.revision + 1,
    })
    .where(eq(issues.id, issue.id));
  await tx.insert(agentIssueHistory).values({
    issueId: issue.id,
    actorId,
    action,
    runId,
    fromStatus: issue.status,
    toStatus: status,
  });
}

function deliveryGroup(skill: string | null) {
  return `delivery:run:${isOfficialSkillId(skill) ? skill : "none"}:none`;
}

// Always inspect the current trace, including tasks that finished after the run.
// A scan may not have written the matching occurrence yet.
async function validPass(tx: Tx, issue: Issue, runId: string) {
  const [run] = await tx.execute<{ skill: string | null }>(sql`
    SELECT r.selected_skill_id AS skill FROM agent_runs r WHERE r.id=${runId} AND ${usableHealthRun}`);
  if (!run || (issue.signal === "delivery" && deliveryGroup(run.skill) !== issue.fingerprint))
    return false;
  const hits = await detectHealthSignals(tx, [runId]);
  return !hits.some((hit) => hit.fingerprint === issue.fingerprint);
}

async function afterRemoval(tx: Tx, issue: Issue) {
  if (issue.status !== "verified") return {};
  const remaining = await tx.execute(sql`
    SELECT 1 FROM agent_issue_occurrences o JOIN agent_runs r ON r.id=o.run_id
    WHERE o.issue_id=${issue.id} AND o.verdict='passed' AND ${usableHealthRun}
      AND r.release_version=${issue.fixVersion} AND r.created_at >= ${issue.deployedAt?.toISOString() ?? null}::timestamptz
    LIMIT 1`);
  return remaining.length ? {} : { status: "pending" as const };
}

export async function recheckPasses(
  tx: Tx,
  runIds: string[],
  hits: Awaited<ReturnType<typeof detectHealthSignals>>,
) {
  const rows = await tx.execute<{
    id: string;
    runId: string;
    fingerprint: string;
    usable: boolean;
  }>(sql`
    SELECT i.id, o.run_id as "runId", i.fingerprint, (${usableHealthRun}) as usable
    FROM agent_issue_occurrences o JOIN agent_issues i ON i.id=o.issue_id JOIN agent_runs r ON r.id=o.run_id
    WHERE o.verdict='passed' AND o.run_id IN (${sql.join(
      runIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})
    ORDER BY i.id FOR UPDATE OF i`);
  for (const row of rows) {
    if (row.usable && !hits.some((h) => h.runId === row.runId && h.fingerprint === row.fingerprint))
      continue;
    // Remove only the pass. The normal scan will insert any new candidate below.
    const removed = await tx
      .delete(occurrences)
      .where(
        and(
          eq(occurrences.issueId, row.id),
          eq(occurrences.runId, row.runId),
          eq(occurrences.verdict, "passed"),
        ),
      )
      .returning({ id: occurrences.runId });
    if (!removed.length) continue;
    const issue = await getIssue(tx, row.id);
    await save(tx, issue, null, "pass_invalidated", row.runId, await afterRemoval(tx, issue));
  }
}

export async function updateHealthIssue(input: HealthUpdate, actorId: string): Promise<Result> {
  return db.transaction(async (tx) => {
    const issue = await getIssue(tx, input.issueId);
    if (!issue) return "HEALTH_NOT_FOUND";
    if (issue.revision !== input.revision) return "HEALTH_CONFLICT";
    if (
      Boolean(input.fixVersion) !== Boolean(input.deployedAt) ||
      (input.deployedAt && Date.parse(input.deployedAt) > Date.now())
    )
      return "HEALTH_INVALID_RELEASE";
    if (input.status === "verified" || input.status === "pending") {
      if (input.fixVersion && input.deployedAt) {
        const evidence = await tx.execute<{ id: string; verdict: string }>(sql`
          SELECT r.id, o.verdict
          FROM agent_issue_occurrences o JOIN agent_runs r ON r.id=o.run_id
          WHERE o.issue_id=${issue.id} AND o.verdict IN ('confirmed','passed') AND r.release_version=${input.fixVersion}
            AND r.created_at >= ${input.deployedAt}::timestamptz`);
        if (evidence.some((row) => row.verdict === "confirmed")) return "HEALTH_RECURRENCE";
        if (input.status === "verified") {
          let valid = false;
          for (const row of evidence) {
            if (await validPass(tx, issue, row.id)) {
              valid = true;
              break;
            }
          }
          if (!valid) return "HEALTH_INVALID_PASS";
        }
      } else if (input.status === "verified") return "HEALTH_INVALID_PASS";
    }
    await save(tx, issue, actorId, "update", null, input);
    return "ok";
  });
}

export async function reviewHealthRun(input: HealthReview, actorId: string): Promise<Result> {
  return db.transaction(async (tx) => {
    const issue = await getIssue(tx, input.issueId);
    if (!issue) return "HEALTH_NOT_FOUND";
    if (issue.revision !== input.revision) return "HEALTH_CONFLICT";
    return recordReview(tx, issue, input.runId, input.verdict, actorId);
  });
}

async function recordReview(
  tx: Tx,
  issue: Issue,
  runId: string,
  verdict: HealthReview["verdict"],
  actorId: string,
  flag = false,
): Promise<Result> {
  const [run] = await tx
    .select({
      version: agentRuns.releaseVersion,
      createdAt: agentRuns.createdAt,
      status: agentRuns.status,
    })
    .from(agentRuns)
    .where(eq(agentRuns.id, runId));
  if (!run) return "HEALTH_NOT_FOUND";
  const [old] = await tx
    .select({ verdict: occurrences.verdict })
    .from(occurrences)
    .where(and(eq(occurrences.issueId, issue.id), eq(occurrences.runId, runId)))
    .for("update");

  const onFix =
    issue.deployedAt &&
    run.createdAt >= issue.deployedAt &&
    run.version &&
    run.version === issue.fixVersion;
  if (
    verdict === "passed" &&
    (!onFix ||
      run.status !== "completed" ||
      (old && old.verdict !== "excluded" && old.verdict !== "passed") ||
      !(await validPass(tx, issue, runId)))
  )
    return "HEALTH_INVALID_PASS";
  if (old?.verdict === verdict) return "ok";
  if (!old && verdict !== "passed" && !flag) return "HEALTH_NOT_FOUND";
  const values = { issueId: issue.id, runId, verdict, source: "admin" };
  await tx
    .insert(occurrences)
    .values(values)
    .onConflictDoUpdate({
      target: [occurrences.issueId, occurrences.runId],
      set: { source: "admin", verdict, updatedAt: new Date() },
    });
  const reopen =
    verdict === "confirmed" && onFix && (issue.status === "verified" || issue.status === "pending");
  await save(
    tx,
    issue,
    actorId,
    reopen ? "recurrence" : verdict,
    runId,
    reopen ? { status: "open" } : old?.verdict === "passed" ? await afterRemoval(tx, issue) : {},
  );
  return "ok";
}

export async function flagHealthRun(
  runId: string,
  signal: "delivery" | "repeat",
  actorId: string,
): Promise<Result> {
  return db.transaction(async (tx) => {
    const [run] = await tx
      .select({ skill: agentRuns.selectedSkillId })
      .from(agentRuns)
      .where(eq(agentRuns.id, runId));
    if (!run) return "HEALTH_NOT_FOUND";
    const fingerprint = signal === "delivery" ? deliveryGroup(run.skill) : "repeat:run:none:none";
    await tx.insert(issues).values({ fingerprint, signal }).onConflictDoNothing();
    const [issue] = await tx
      .select()
      .from(issues)
      .where(eq(issues.fingerprint, fingerprint))
      .for("update");
    return recordReview(tx, issue, runId, "confirmed", actorId, true);
  });
}
