import postgres from "postgres";
import {
  evaluateGenerationCutover,
  GENERATION_CUTOVER_AUDIT_MODES,
  type GenerationCutoverAuditMode,
  type GenerationCutoverCounts,
} from "../lib/generation-cutover-audit";
import { WORKFLOW_CAPABILITY_KEYS } from "../lib/generation-workflow-capabilities";

type AuditArguments = {
  mode: GenerationCutoverAuditMode;
  windowStart: Date;
  minWorkflowTasks: number;
};

type CountRow = {
  workflow_tasks: number;
  legacy_tasks: number;
  active_legacy_tasks: number;
  pending_outbox: number;
  stale_pending_outbox: number;
  dead_outbox: number;
  unsettled_terminal_tasks: number;
  submission_unknown_attempts: number;
  overdue_attempts: number;
  expired_lane_leases: number;
  inconsistent_workflow_phases: number;
  workflow_tasks_missing_outbox: number;
  succeeded_tasks_missing_results: number;
  missing_result_assets: number;
  duplicate_result_assets: number;
  duplicate_provider_request_ids: number;
  duplicate_charge_effects: number;
  active_payment_notifications: number;
  failed_payment_notifications: number;
};

type CapabilityRow = {
  operation: string;
  provider: string;
  provider_model: string;
  tasks: number;
};

function argumentValue(argv: string[], name: string): string | undefined {
  const inline = argv.find((value) => value.startsWith(`${name}=`));
  if (inline) return inline.slice(name.length + 1);
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
}

function parsePositiveInteger(raw: string | undefined, fallback: number, label: string): number {
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${label} must be a positive integer`);
  }
  return value;
}

export function parseGenerationCutoverAuditArguments(
  argv: string[],
  now = new Date(),
): AuditArguments {
  const rawMode = argumentValue(argv, "--mode") ?? "canary";
  if (!GENERATION_CUTOVER_AUDIT_MODES.includes(rawMode as GenerationCutoverAuditMode)) {
    throw new Error("--mode must be canary or deletion");
  }
  const mode = rawMode as GenerationCutoverAuditMode;
  const defaultWindowHours = mode === "deletion" ? 7 * 24 : 24;
  const windowHours = parsePositiveInteger(
    argumentValue(argv, "--window-hours"),
    defaultWindowHours,
    "--window-hours",
  );
  const rawSince = argumentValue(argv, "--since");
  const windowStart = rawSince
    ? new Date(rawSince)
    : new Date(now.getTime() - windowHours * 60 * 60 * 1000);
  if (!Number.isFinite(windowStart.getTime()) || windowStart >= now) {
    throw new Error("--since must be a valid ISO timestamp before the current time");
  }
  return {
    mode,
    windowStart,
    minWorkflowTasks: parsePositiveInteger(
      argumentValue(argv, "--min-workflow"),
      mode === "deletion" ? 100 : 1,
      "--min-workflow",
    ),
  };
}

function toCounts(row: CountRow): GenerationCutoverCounts {
  return {
    workflowTasks: row.workflow_tasks,
    legacyTasks: row.legacy_tasks,
    activeLegacyTasks: row.active_legacy_tasks,
    pendingOutbox: row.pending_outbox,
    stalePendingOutbox: row.stale_pending_outbox,
    deadOutbox: row.dead_outbox,
    unsettledTerminalTasks: row.unsettled_terminal_tasks,
    submissionUnknownAttempts: row.submission_unknown_attempts,
    overdueAttempts: row.overdue_attempts,
    expiredLaneLeases: row.expired_lane_leases,
    inconsistentWorkflowPhases: row.inconsistent_workflow_phases,
    workflowTasksMissingOutbox: row.workflow_tasks_missing_outbox,
    succeededTasksMissingResults: row.succeeded_tasks_missing_results,
    missingResultAssets: row.missing_result_assets,
    duplicateResultAssets: row.duplicate_result_assets,
    duplicateProviderRequestIds: row.duplicate_provider_request_ids,
    duplicateChargeEffects: row.duplicate_charge_effects,
    activePaymentNotifications: row.active_payment_notifications,
    failedPaymentNotifications: row.failed_payment_notifications,
  };
}

async function collectAuditReport(sql: postgres.Sql, args: AuditArguments, now: Date) {
  const [counts] = await sql<CountRow[]>`
    SELECT
      (SELECT count(*)::int FROM generation_tasks
        WHERE created_at >= ${args.windowStart} AND execution_engine = 'cloudflare_workflow')
        AS workflow_tasks,
      (SELECT count(*)::int FROM generation_tasks
        WHERE created_at >= ${args.windowStart} AND execution_engine = 'legacy_worker')
        AS legacy_tasks,
      (SELECT count(*)::int FROM generation_tasks
        WHERE execution_engine = 'legacy_worker' AND status IN ('queued', 'running'))
        AS active_legacy_tasks,
      (SELECT count(*)::int FROM generation_dispatch_outbox WHERE status = 'pending')
        AS pending_outbox,
      (SELECT count(*)::int FROM generation_dispatch_outbox
        WHERE status = 'pending' AND next_attempt_at <= now()
          AND updated_at < now() - interval '5 minutes')
        AS stale_pending_outbox,
      (SELECT count(*)::int FROM generation_dispatch_outbox WHERE status = 'dead')
        AS dead_outbox,
      (SELECT count(*)::int FROM generation_tasks
        WHERE status IN ('succeeded', 'failed', 'cancelled')
          AND credits_reservation_status = 'reserved')
        AS unsettled_terminal_tasks,
      (SELECT count(*)::int FROM generation_attempts WHERE status = 'submission_unknown')
        AS submission_unknown_attempts,
      (SELECT count(*)::int FROM generation_attempts
        WHERE status IN ('submitting', 'submitted', 'waiting_provider')
          AND provider_deadline_at < now())
        AS overdue_attempts,
      (SELECT count(*)::int FROM generation_lane_leases WHERE expires_at < now())
        AS expired_lane_leases,
      (SELECT count(*)::int FROM generation_tasks
        WHERE execution_engine = 'cloudflare_workflow' AND (
          (status IN ('succeeded', 'failed', 'cancelled') AND execution_phase IS NOT NULL)
          OR (status IN ('queued', 'running') AND execution_phase IS NULL)
        ))
        AS inconsistent_workflow_phases,
      (SELECT count(*)::int FROM generation_tasks t
        LEFT JOIN generation_dispatch_outbox o ON o.task_id = t.id
        WHERE t.created_at >= ${args.windowStart}
          AND t.execution_engine = 'cloudflare_workflow'
          AND o.id IS NULL)
        AS workflow_tasks_missing_outbox,
      (SELECT count(*)::int FROM generation_tasks
        WHERE created_at >= ${args.windowStart}
          AND execution_engine = 'cloudflare_workflow'
          AND status = 'succeeded'
          AND CASE
            WHEN jsonb_typeof(results) = 'array' THEN jsonb_array_length(results) = 0
            ELSE true
          END)
        AS succeeded_tasks_missing_results,
      (SELECT count(*)::int FROM (
        SELECT t.id, result->>'mediaId' AS media_id
        FROM generation_tasks t
        CROSS JOIN LATERAL jsonb_array_elements(COALESCE(t.results, '[]'::jsonb)) result
        WHERE t.created_at >= ${args.windowStart}
          AND t.execution_engine = 'cloudflare_workflow'
      ) refs
      LEFT JOIN ai_images asset ON asset.id::text = refs.media_id
      WHERE asset.id IS NULL)
        AS missing_result_assets,
      (SELECT count(*)::int FROM (
        SELECT t.id, result->>'mediaId' AS media_id
        FROM generation_tasks t
        CROSS JOIN LATERAL jsonb_array_elements(COALESCE(t.results, '[]'::jsonb)) result
        WHERE t.created_at >= ${args.windowStart}
          AND t.execution_engine = 'cloudflare_workflow'
        GROUP BY t.id, result->>'mediaId'
        HAVING count(*) > 1
      ) duplicates)
        AS duplicate_result_assets,
      (SELECT count(*)::int FROM (
        SELECT provider, provider_request_id
        FROM generation_attempts
        WHERE created_at >= ${args.windowStart} AND provider_request_id IS NOT NULL
        GROUP BY provider, provider_request_id
        HAVING count(*) > 1
      ) duplicates)
        AS duplicate_provider_request_ids,
      (SELECT count(*)::int FROM (
        SELECT effects.task_id, effects.type
        FROM (
          SELECT bl.metadata->>'taskId' AS task_id, bl.type FROM balance_ledger bl
          UNION ALL
          SELECT cr.metadata->>'taskId' AS task_id, cr.type FROM credit_records cr
        ) effects
        JOIN generation_tasks t ON t.id::text = effects.task_id
        WHERE t.created_at >= ${args.windowStart}
          AND t.execution_engine = 'cloudflare_workflow'
          AND effects.type IN (
            'generation', 'video', 'decompose',
            'generation_refund', 'video_refund', 'decompose_refund'
          )
        GROUP BY effects.task_id, effects.type
        HAVING count(*) > 1
      ) duplicates)
        AS duplicate_charge_effects,
      (SELECT count(*)::int FROM payment_notifications WHERE status IN ('pending', 'processing'))
        AS active_payment_notifications,
      (SELECT count(*)::int FROM payment_notifications WHERE status = 'failed')
        AS failed_payment_notifications
  `;

  if (!counts) throw new Error("Cutover audit count query returned no row");

  const statusBreakdown = await sql`
    SELECT execution_engine, status, count(*)::int AS count
    FROM generation_tasks
    WHERE created_at >= ${args.windowStart}
    GROUP BY execution_engine, status
    ORDER BY execution_engine, status
  `;
  const modelBreakdown = await sql`
    SELECT
      provider,
      provider_model,
      execution_engine,
      count(*)::int AS tasks,
      count(*) FILTER (WHERE status = 'succeeded')::int AS succeeded,
      count(*) FILTER (WHERE status = 'failed')::int AS failed,
      count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
      percentile_cont(0.5) WITHIN GROUP (
        ORDER BY extract(epoch FROM (finished_at - created_at)) * 1000
      ) FILTER (WHERE finished_at IS NOT NULL)::double precision AS total_latency_p50_ms,
      percentile_cont(0.95) WITHIN GROUP (
        ORDER BY extract(epoch FROM (finished_at - created_at)) * 1000
      ) FILTER (WHERE finished_at IS NOT NULL)::double precision AS total_latency_p95_ms
    FROM generation_tasks
    WHERE created_at >= ${args.windowStart}
    GROUP BY provider, provider_model, execution_engine
    ORDER BY provider, provider_model, execution_engine
  `;
  const capabilityBreakdown = await sql<CapabilityRow[]>`
    SELECT
      CASE
        WHEN type = 'image_generate'
          THEN COALESCE(request_payload->>'operation', 'generate')
        ELSE type::text
      END AS operation,
      provider,
      provider_model,
      count(*)::int AS tasks
    FROM generation_tasks
    WHERE created_at >= ${args.windowStart}
      AND execution_engine = 'cloudflare_workflow'
    GROUP BY operation, provider, provider_model
    ORDER BY operation, provider, provider_model
  `;

  const snapshot = {
    generatedAt: now.toISOString(),
    windowStart: args.windowStart.toISOString(),
    windowHours: Math.round(((now.getTime() - args.windowStart.getTime()) / 3_600_000) * 100) / 100,
    counts: toCounts(counts),
    observedCapabilityKeys: capabilityBreakdown.map(
      (row) => `${row.operation}:${row.provider}:${row.provider_model}`,
    ),
  };
  return {
    snapshot,
    statusBreakdown,
    modelBreakdown,
    capabilityBreakdown,
    audit: evaluateGenerationCutover(snapshot, {
      mode: args.mode,
      minWorkflowTasks: args.minWorkflowTasks,
      requiredCapabilityKeys: WORKFLOW_CAPABILITY_KEYS,
    }),
  };
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is not set");
  const now = new Date();
  const args = parseGenerationCutoverAuditArguments(process.argv.slice(2), now);
  const sql = postgres(databaseUrl, { max: 1, connect_timeout: 10, idle_timeout: 5 });
  try {
    const report = await collectAuditReport(sql, args, now);
    console.log(JSON.stringify(report, null, 2));
    if (!report.audit.automatedChecksPassed) process.exitCode = 2;
  } finally {
    await sql.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
