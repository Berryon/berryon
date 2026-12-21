import { and, eq, inArray, sql } from "drizzle-orm";
import { db, getSqlClient } from "../db";
import { agentHealthCursor, agentIssueOccurrences, agentIssues } from "../db/schema";
import { detectHealthSignals, linkedAgentTask } from "./agent-health-signals";
import { recheckPasses } from "./agent-health-write";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

let inflightScan: Promise<void> | null = null;

// Short per-batch transactions avoid pinning PostgreSQL's VACUUM xmin horizon across large
// catch-up windows while a session advisory lock coordinates replicas across the whole scan.
export async function scanAgentHealth() {
  if (inflightScan) return inflightScan;
  const run = runScanAgentHealth().finally(() => {
    if (inflightScan === run) inflightScan = null;
  });
  inflightScan = run;
  return run;
}

async function runScanAgentHealth() {
  const lockConn = await getSqlClient().reserve();
  let lockHeld = false;
  try {
    await lockConn`SELECT pg_advisory_lock(hashtext('berryon:agent-health:v1'))`;
    lockHeld = true;

    const claim = await db.transaction(async (tx) => {
      const [window] = await tx.execute<{ since: string; until: string }>(sql`
        SELECT coalesce(scanned_at - interval '10 minutes', now() - interval '30 days') AS since,
          now() AS until
        FROM (SELECT (SELECT scanned_at FROM agent_health_cursor WHERE id='main') AS scanned_at) w
        WHERE scanned_at IS NULL OR scanned_at < now() - interval '15 seconds'`);
      if (!window) return null;
      const ids = await tx.execute<{ id: string }>(sql`
        SELECT id FROM agent_runs
        WHERE updated_at >= ${window.since} AND updated_at < ${window.until}
        UNION
        SELECT r.id FROM generation_tasks t JOIN agent_runs r
          ON ${linkedAgentTask}
        WHERE t.updated_at >= ${window.since} AND t.updated_at < ${window.until}
        ORDER BY id`);
      return { window, ids: ids.map((row) => row.id) };
    });

    if (!claim) return;

    for (let offset = 0; offset < claim.ids.length; offset += 200) {
      const batch = claim.ids.slice(offset, offset + 200);
      await db.transaction(async (tx) => {
        await recordCandidates(tx, batch);
      });
    }

    const scannedAt = new Date(claim.window.until);
    await db.transaction(async (tx) => {
      await tx
        .insert(agentHealthCursor)
        .values({ id: "main", scannedAt })
        .onConflictDoUpdate({
          target: agentHealthCursor.id,
          set: { scannedAt: sql`GREATEST(${agentHealthCursor.scannedAt}, EXCLUDED.scanned_at)` },
        });
    });
  } finally {
    try {
      if (lockHeld) {
        await lockConn`SELECT pg_advisory_unlock(hashtext('berryon:agent-health:v1'))`;
      }
    } finally {
      lockConn.release();
    }
  }
}

async function recordCandidates(tx: Tx, runIds: string[]) {
  const hits = await detectHealthSignals(tx, runIds);
  await recheckPasses(tx, runIds, hits);
  const unique = new Map(hits.map((hit) => [hit.fingerprint, hit.signal]));
  const active = new Set<string>();
  if (unique.size) {
    await tx
      .insert(agentIssues)
      .values([...unique].map(([fingerprint, signal]) => ({ fingerprint, signal })))
      .onConflictDoNothing();
    const groups = await tx
      .select({ id: agentIssues.id, fingerprint: agentIssues.fingerprint })
      .from(agentIssues)
      .where(inArray(agentIssues.fingerprint, [...unique.keys()]));
    const groupIds = new Map(groups.map((row) => [row.fingerprint, row.id]));
    const rows = hits.map(({ runId, fingerprint, code, firstChunkMs }) => {
      const issueId = groupIds.get(fingerprint);
      if (!issueId) throw new Error("Missing Agent health group");
      active.add(issueId + runId);
      return { issueId, runId, code, firstChunkMs, source: "scan", verdict: "candidate" };
    });
    await tx
      .insert(agentIssueOccurrences)
      .values(rows)
      .onConflictDoUpdate({
        target: [agentIssueOccurrences.issueId, agentIssueOccurrences.runId],
        set: {
          code: sql`excluded.code`,
          firstChunkMs: sql`excluded.first_chunk_ms`,
          updatedAt: sql`now()`,
        },
        setWhere: sql`agent_issue_occurrences.source = 'scan' AND
        (agent_issue_occurrences.code,agent_issue_occurrences.first_chunk_ms)
        IS DISTINCT FROM (excluded.code,excluded.first_chunk_ms)`,
      });
  }
  // A failed task can settle successfully later. Never erase a human disposition.
  const candidates = await tx
    .select({ issueId: agentIssueOccurrences.issueId, runId: agentIssueOccurrences.runId })
    .from(agentIssueOccurrences)
    .where(
      and(inArray(agentIssueOccurrences.runId, runIds), eq(agentIssueOccurrences.source, "scan")),
    );
  const stale = candidates.filter((row) => !active.has(row.issueId + row.runId));
  if (stale.length) {
    const pairs = stale.map((row) => sql`(${row.issueId}::uuid,${row.runId}::uuid)`);
    await tx
      .delete(agentIssueOccurrences)
      .where(sql`source='scan' AND (issue_id,run_id) IN (${sql.join(pairs, sql`, `)})`);
  }
}
