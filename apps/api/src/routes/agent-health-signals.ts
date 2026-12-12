import { type AgentRunStatus, ERROR_CODES, type HealthSignal } from "@repo/shared";
import { sql } from "drizzle-orm";
import type { db } from "../db";
import { agentEvents, agentMessages, agentRuns, agentSteps, generationTasks } from "../db/schema";

type Detection = {
  runId: string;
  signal: HealthSignal;
  fingerprint: string;
  code: string | null;
  firstChunkMs: number | null;
};

// These are persisted strings, including provider and model output. Never use their
// shape (e.g. ALL_CAPS) as proof that a value is safe to put in the issue ledger.
const codes = new Set<string>([
  ...Object.values(ERROR_CODES),
  "AGENT_RUNTIME_FAILED",
  "AGENT_RUNTIME_TIMEOUT",
  "REMOTE_IMAGE_FETCH_FAILED",
  "AGENT_PROTOCOL_VIOLATION",
  "AGENT_MAX_TOKENS",
  "AGENT_MAX_TURNS",
  "MODEL_REFERENCE_NOT_FOUND",
  "MODEL_REFERENCE_LIMIT_EXCEEDED",
  "MODEL_TOOL_INPUT_INVALID",
  "MODEL_LAYOUT_POSTCONDITION_UNMET",
  "MODEL_CANVAS_SHAPE_NOT_FOUND",
  "MODEL_CANVAS_ACTION_NO_OP",
  "MODEL_CANVAS_RELATION_INVALID",
  "MODEL_DOCUMENT_REVIEW_REQUIRED",
  "MODEL_UNSUPPORTED_PROVENANCE",
  "MODEL_DELIVERY_FRAME_OVERFLOW",
  "MODEL_CANVAS_READ_EMPTY",
  "MODEL_WEB_SEARCH_ALREADY_USED",
  "MODEL_WEB_FETCH_ALREADY_USED",
  "DECOMPOSITION_MODE_REQUIRED",
  "INVALID_EFFECT_SKILL_INPUT",
]);

const corrections = new Set([
  "RESPONSE_LANGUAGE_MISMATCH",
  "OUTPUT_REVIEW_UNAVAILABLE",
  "UNVERIFIED_TASK_STATE",
  "UNGROUNDED_DELIVERABLE_CLAIM",
  "SERVER_TASK_MARKER_WITHOUT_TOOL",
  "TOOL_USE_STOP_BUT_NO_TOOLS",
  "REQUIRED_TOOL_MISSING",
  "ACTION_CLAIM_WITHOUT_TOOL",
  "COMPLETION_CLAIM_WITHOUT_TOOL",
  "SUCCESSFUL_ACTION_DENIED",
  "TEXTUAL_TOOL_CALL",
  "MALFORMED_MESSAGE_ENVELOPE",
  "AMBIGUOUS_PRIMARY_ARTIFACT",
  "NON_COMMITTED_DEFINITION_IDENTITY",
  "EXACT_LIST_MISMATCH",
  "COMMITTED_CONSTRAINT_CONFLICT",
  "UNAUTHORIZED_COMMITTED_CONSTRAINT_CHANGE",
  "MISSING_PRIMARY_ARTIFACT",
  "MISSING_DEFINITION_IDENTITY",
  "MISSING_DEFINITION_CONSTRAINTS",
  "IMAGE_OUTPUT_COUNT_MISMATCH",
  "ASK_USER_INCOMPLETE",
  "ASK_USER_DUPLICATE_ID",
  "ASK_USER_BATCH_INVALID",
  "ASK_USER_MULTI_PROMPT",
]);

const tools = new Set([
  "generate_image",
  "generate_video",
  "decompose_image",
  "inspect_image",
  "read_canvas",
  "move_shape",
  "select_shape",
  "arrange_shapes",
  "create_script",
  "update_script",
  "save_reference_card",
  "web_fetch",
  "web_search",
  "fs_list",
  "fs_read",
  "fs_grep",
  "skill",
  "skill_read",
  "skill_search",
  "ask_user",
]);

type RunTrace = {
  id: string;
  status: AgentRunStatus;
  repeated: boolean;
  steps:
    | {
        slow: boolean;
        firstChunkMs: unknown;
        empty: boolean;
        retry: boolean;
        violation: string | null;
        corrections: unknown;
      }[]
    | null;
  faults:
    | {
        kind: "error" | "retry" | "tool" | "generation";
        tool: string | null;
        code: string | null;
      }[]
    | null;
};

function classify(run: RunTrace): Detection[] {
  const hits = new Map<string, Detection>();
  function record(
    signal: HealthSignal,
    stage: "run" | "model" | "tool" | "task",
    code: string | null = null,
    tool: string | null = null,
    firstChunkMs: number | null = null,
  ) {
    const fingerprint = [
      signal,
      stage,
      tool && tools.has(tool) ? tool : "none",
      code ?? "none",
    ].join(":");
    const previous = hits.get(fingerprint);
    if (previous && (previous.firstChunkMs ?? -1) >= (firstChunkMs ?? -1)) return;
    hits.set(fingerprint, { runId: run.id, signal, fingerprint, code, firstChunkMs });
  }

  if (run.repeated) record("repeat", "run");
  for (const step of run.steps ?? []) {
    if (step.slow) {
      const ms = step.firstChunkMs;
      record(
        "slow",
        "model",
        "SLOW_TTFC",
        null,
        typeof ms === "number" && ms >= 0 && ms <= 2_147_483_647 ? Math.round(ms) : null,
      );
    }
    if (step.empty) record("empty", "model", "EMPTY_RESPONSE");

    // Legacy protocolViolation and Mastra's processorCorrections can describe
    // the same rejection as discarded / PROCESSOR_RETRY.
    const reasons = [
      step.violation,
      ...(Array.isArray(step.corrections) ? step.corrections : []),
    ].filter((reason): reason is string => typeof reason === "string" && reason.length > 0);
    const known = reasons.filter((reason) => corrections.has(reason));
    for (const code of known) record("retry", "model", code);
    if (!known.length && (reasons.length || step.retry)) record("retry", "model");
  }

  let balance = false;
  let failureCode: string | null = null;
  let limitCode: string | null = null;
  for (const fault of run.faults ?? []) {
    const code = fault.code && codes.has(fault.code) ? fault.code : null;
    if (code === ERROR_CODES.INSUFFICIENT_BALANCE) {
      balance = true;
      record("balance", "run", code);
    } else if (fault.kind === "error") {
      if (code === "AGENT_MAX_TOKENS" || code === "AGENT_MAX_TURNS") limitCode = code;
      else if (code) failureCode = code;
    } else if (fault.kind === "generation") {
      record("generation", "task", code, fault.tool);
    } else {
      record(fault.kind, "tool", code, fault.tool);
    }
  }

  if (run.status === "failed") record("failure", "run", failureCode);
  if (run.status === "cancelled") record("cancelled", "run");
  if (run.status === "blocked" && !balance) record("blocked", "run");
  if (run.status === "limit_reached") record("limit", "run", limitCode);
  return [...hits.values()];
}

// All queries use aliases r (run) and t (task). An explicit run ID takes
// precedence over legacy links, even when both reference the same task.
export const linkedAgentTask = sql`t.source='agent' AND t.user_id = r.user_id AND t.project_id = r.project_id
  AND (t.request_payload #>> '{metadata,agent,runId}' = r.id::text
    OR (t.request_payload #>> '{metadata,agent,runId}' IS NULL AND (
      EXISTS (SELECT 1 FROM agent_events e WHERE e.run_id = r.id
        AND e.user_id = r.user_id AND e.project_id = r.project_id
        AND e.type IN ('error','tool_status','tool_call','media_result','canvas_change')
        AND e.payload->>'taskId' = t.id::text)
      OR EXISTS (SELECT 1 FROM agent_messages m
        CROSS JOIN LATERAL json_array_elements(
          CASE WHEN json_typeof(m.content) = 'array' THEN m.content ELSE '[]'::json END
        ) segment WHERE m.id = r.assistant_message_id AND m.role='assistant'
          AND m.user_id = r.user_id AND m.project_id = r.project_id
          AND segment->>'type' = 'generation_task' AND segment->>'taskId'=t.id::text)
    )))`;

export const usableHealthRun = sql`r.status='completed' AND NOT EXISTS (
  SELECT 1 FROM generation_tasks t WHERE ${linkedAgentTask} AND t.status <> 'succeeded'
)`;

export async function detectHealthSignals(
  tx: Pick<typeof db, "execute">,
  runIds: string[],
): Promise<Detection[]> {
  if (!runIds.length) return [];
  // One snapshot per batch. Keep message contents, tool arguments and diagnostic
  // text inside Postgres. Probe prior runs outside this batch for repeat review.
  const rows = await tx.execute<RunTrace>(sql`
    WITH runs AS (
      SELECT id, user_id, project_id, status, created_at, user_message_id, assistant_message_id
      FROM ${agentRuns} WHERE id IN (${sql.join(
        runIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})
    ), events AS (
      SELECT e.run_id, e.sequence, e.type, e.payload->>'status' AS status,
        e.payload->>'toolName' AS tool, e.payload->>'taskId' AS task_id,
        e.payload->>'taskStatus' AS task_status,
        CASE WHEN e.type = 'error' THEN e.payload->>'code' ELSE e.payload->>'errorCode' END AS code
      FROM runs r JOIN ${agentEvents} e ON e.run_id = r.id
        AND e.user_id = r.user_id AND e.project_id = r.project_id
      WHERE e.type IN ('error', 'tool_status', 'tool_call', 'media_result', 'canvas_change')
    ), faults AS (
      SELECT run_id, sequence,
        CASE WHEN type = 'error' THEN 'error'
          WHEN status = 'retry' THEN 'retry' ELSE 'tool' END AS kind, tool, code
      FROM events
      WHERE type = 'error' OR (type = 'tool_status' AND status IN ('error', 'retry')
        AND task_status IS NULL AND task_id IS NULL)
      UNION ALL
      -- A reconciled task also writes a tool_status error (even for cancellation).
      -- Count the authoritative failed task once, never infer a second tool failure.
      SELECT r.id, NULL, 'generation', COALESCE(t.request_payload #>> '{metadata,agent,toolName}',
        CASE WHEN t.type = 'image_generate' THEN 'generate_image' ELSE 'generate_video' END), t.error_code
      FROM runs r JOIN ${generationTasks} t ON ${linkedAgentTask}
      WHERE t.status = 'failed'
    ), grouped_faults AS (
      SELECT run_id, jsonb_agg(jsonb_build_object('kind', kind, 'tool', tool, 'code', code)
        ORDER BY sequence, tool, code) AS faults
      FROM faults GROUP BY run_id
    )
    SELECT r.id, r.status,
      EXISTS (
        SELECT 1 FROM ${agentRuns} prior
        JOIN ${agentMessages} pm ON pm.id = prior.user_message_id
          AND pm.user_id = prior.user_id AND pm.project_id = prior.project_id AND pm.role = 'user'
        WHERE prior.project_id = r.project_id AND prior.user_id = r.user_id
          AND prior.created_at >= r.created_at - interval '3 minutes'
          AND (prior.created_at, prior.id) < (r.created_at, r.id)
          AND pm.content::jsonb = m.content::jsonb
          AND EXISTS (
            SELECT 1 FROM json_array_elements(
              CASE WHEN json_typeof(m.content) = 'array' THEN m.content ELSE '[]'::json END
            ) part WHERE part->>'type' = 'text' AND part->>'content' ~ '[^[:space:]]'
          )
      ) AS repeated,
      (SELECT jsonb_agg(jsonb_build_object(
        'slow', response_content->'anomalies' @> '["SLOW_TTFC"]'::jsonb,
        'firstChunkMs', response_content #> '{timing,firstChunkMs}',
        'empty', response_content->'anomalies' @> '["EMPTY_RESPONSE"]'::jsonb,
        'retry', response_content->'anomalies' @> '["PROCESSOR_RETRY"]'::jsonb
          OR response_content->'discarded' = 'true'::jsonb,
        'violation', response_content->'protocolViolation',
        'corrections', response_content->'processorCorrections'
      ) ORDER BY turn_index) FROM ${agentSteps} WHERE run_id = r.id) AS steps,
      f.faults
    FROM runs r
    LEFT JOIN grouped_faults f ON f.run_id = r.id
    LEFT JOIN ${agentMessages} m ON m.id = r.user_message_id
      AND m.user_id = r.user_id AND m.project_id = r.project_id AND m.role = 'user'
    ORDER BY r.id
  `);
  return rows.flatMap(classify);
}
