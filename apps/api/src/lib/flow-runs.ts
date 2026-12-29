import { createHash, randomUUID } from "node:crypto";
import {
  attachFlowResults,
  buildNodeFlowSubmission,
  canonicalFlowValue,
  compactNodeFlowRun,
  type FlowAgentRunReport,
  type FlowApproval,
  type FlowRunList,
  type FlowRunStatus,
  type FlowStepPhase,
  flowPlanDigest,
  flowProposalKey,
  flowRegenerationBaselines,
  flowRunCaps,
  flowStepMatches,
  getFlowAgentNodeRevision,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
  nodeFlowRunMediaType,
  planNodeFlowGroupExecution,
  requestFlowRunActionSchema,
} from "@repo/shared";
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { isAuthAdminUserId } from "../auth-admin-ids";
import { db } from "../db";
import {
  agentEvents,
  agentMessages,
  agentRuns,
  flowRuns,
  generationTasks,
  projects,
  flowRunSteps as steps,
} from "../db/schema";
import { env } from "../env";
import { getDefaultAIService } from "../middleware/services";
import { prepareFlowImageGeneration } from "../routes/ai-images/generate";
import { prepareFlowVideoGeneration } from "../routes/ai-images/video";
import { getLockedBalanceMicroUsd } from "./balance-service";
import { pinRunRoute, resumeDesktopRun } from "./desktop-ai-routing";
import { isAiSourceUnchosen, isDesktopCloud } from "./desktop-cloud-session";
import { publishLocalTaskEvents } from "./generation-task-finalization";
import { normalizeGenerationTaskResults } from "./generation-task-result-compat";
import {
  cancelGenerationTasks,
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "./generation-task-service";
import { lockUserForGenerationTx } from "./generation-task-service-helpers";
import { appLogger } from "./logger";
import { resolveMediaKeys, storeMediaKeys } from "./media-storage-normalize";
import { refreshPricingTariffsIfStale } from "./pricing-tariffs-loader";
import { publishRealtimeEvent } from "./realtime-bus";
import { isSelfHostMode } from "./self-host-mode";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Run = typeof flowRuns.$inferSelect;
type Step = typeof steps.$inferSelect;
type Claim = { id: string; projectId: string; userId: string; lease: string };
export type FlowCheckpoint = "prepared" | "admission" | "admitted" | "projected" | "finished";
type Checkpoint = (point: FlowCheckpoint, id: string) => void | Promise<void>;
const version = sql`${flowRuns.version}+1`;
const due = sql`now()`;
const active = and(isNull(flowRuns.finishedAt), isNotNull(flowRuns.dueAt));
const balancePause = "INSUFFICIENT_BALANCE";
const balanceTimeoutMs = 24 * 60 * 60 * 1000;
const satisfied: FlowStepPhase[] = ["succeeded", "partial", "skipped"];
function reject(code: string, status: 400 | 402 | 404 | 409 | 422 = 409): never {
  throw new GenerationTaskSubmissionError("Flow run could not continue", status, code);
}

function projectWhere(userId: string, projectId: string) {
  return and(
    eq(projects.id, projectId),
    eq(projects.userId, userId),
    eq(projects.editorType, "flow"),
    isNull(projects.deletedAt),
  );
}
async function lockDocument(tx: Tx, owner: { userId: string; projectId: string }) {
  const [row] = await tx
    .select({ data: projects.canvasData })
    .from(projects)
    .where(projectWhere(owner.userId, owner.projectId))
    .for("update");
  if (!row) return null;
  return nodeFlowDocumentSchema.parse(resolveMediaKeys(row.data));
}
export async function hasActiveFlowTarget(
  tx: Tx,
  projectId: string,
  nodeIds: string[],
  since?: number,
) {
  if (!nodeIds.length) return false;
  const [row] = await tx
    .select({ id: steps.id })
    .from(steps)
    .innerJoin(flowRuns, eq(flowRuns.id, steps.runId))
    .where(
      and(
        eq(flowRuns.projectId, projectId),
        inArray(steps.nodeId, nodeIds),
        since === undefined ? active : or(active, gt(flowRuns.sequence, since)),
      ),
    )
    .limit(1);
  return !!row;
}

export function flowServerRunsEnabled(userId: string) {
  return (
    env.FLOW_SERVER_RUNS === "true" ||
    (env.FLOW_SERVER_RUNS === "canary" && isAuthAdminUserId(userId))
  );
}

export async function approveFlowRun(userId: string, input: FlowApproval) {
  const hash = createHash("sha256").update(canonicalFlowValue(input)).digest("hex");
  const { projectId, approvalId, groupId } = input;
  if (isAiSourceUnchosen()) reject("AI_SOURCE_REQUIRED", 422);
  await refreshPricingTariffsIfStale();
  return db.transaction(async (tx) => {
    const balance = await getLockedBalanceMicroUsd(tx, userId);
    const doc = await lockDocument(tx, { userId, projectId });
    if (!doc) reject("NOT_FOUND", 404);
    const [prior] = await tx
      .select({ id: flowRuns.id, hash: flowRuns.commandHash })
      .from(flowRuns)
      .where(
        and(
          eq(flowRuns.projectId, projectId),
          eq(flowRuns.userId, userId),
          eq(flowRuns.approvalId, approvalId),
        ),
      );
    if (prior) {
      if (prior.hash !== hash) reject("IDEMPOTENCY_KEY_REUSED");
      return prior.id;
    }
    const { proposal, baselines } = input;
    if (proposal && proposal._type !== "request_flow_run") reject("FLOW_INVALID_INPUT", 400);
    if (proposal) {
      if (proposal.projectId !== projectId || groupId !== flowProposalKey(proposal))
        reject("FLOW_CHANGED");
      const [previous] = await tx
        .select({ id: flowRuns.id, agent: flowRuns.agent })
        .from(flowRuns)
        .where(
          and(
            eq(flowRuns.projectId, projectId),
            eq(flowRuns.userId, userId),
            eq(flowRuns.groupId, groupId),
            isNotNull(flowRuns.agent),
          ),
        );
      if (previous) {
        if (canonicalFlowValue(previous.agent?.proposal) !== canonicalFlowValue(proposal))
          reject("FLOW_CHANGED");
        return previous.id;
      }
      const [event] = await tx
        .select({ payload: agentEvents.payload })
        .from(agentEvents)
        .where(
          and(
            eq(agentEvents.runId, proposal.runId),
            eq(agentEvents.projectId, projectId),
            eq(agentEvents.userId, userId),
            eq(agentEvents.type, "flow_proposal"),
            sql`${agentEvents.payload}->>'toolCallId' = ${proposal.toolCallId}`,
          ),
        )
        .orderBy(asc(agentEvents.sequence))
        .limit(1);
      const recorded = requestFlowRunActionSchema.safeParse(event?.payload);
      if (!recorded.success || canonicalFlowValue(recorded.data) !== canonicalFlowValue(proposal))
        reject("FLOW_CHANGED");
      for (const id of proposal.nodeIds) {
        const node = doc.nodes.find((n) => n.id === id);
        if (
          !node ||
          (node.type !== "image" && node.type !== "video") ||
          proposal.expectedRevisions[id] !== getFlowAgentNodeRevision(node)
        )
          reject("FLOW_CHANGED");
      }
    }
    const expected = proposal?.regenerate
      ? flowRegenerationBaselines(doc, proposal.nodeIds)
      : undefined;
    if (canonicalFlowValue(baselines) !== canonicalFlowValue(expected)) reject("FLOW_CHANGED");
    if (!flowServerRunsEnabled(userId)) reject("FLOW_DISABLED");
    if (doc.revision !== input.revision) reject("FLOW_CHANGED");
    const plan = planNodeFlowGroupExecution(
      doc,
      proposal
        ? { id: groupId, title: "", nodeIds: proposal.nodeIds, regenerate: expected }
        : groupId,
      { billingEnabled: !isSelfHostMode() || isDesktopCloud() },
    );
    if (!plan?.canRun || (await flowPlanDigest(plan)) !== input.digest) reject("FLOW_CHANGED");
    if (
      plan.totalMicroUsd !== input.total ||
      canonicalFlowValue(flowRunCaps(plan)) !== canonicalFlowValue(input.caps)
    )
      reject("QUOTE_CHANGED");
    if (!isSelfHostMode() && balance < input.total) reject("INSUFFICIENT_BALANCE", 402);
    if (
      await hasActiveFlowTarget(
        tx,
        projectId,
        plan.steps.map((s) => s.nodeId),
        input.seen,
      )
    )
      reject("FLOW_CHANGED");
    const [run] = await tx
      .insert(flowRuns)
      .values({
        userId,
        projectId,
        groupId,
        approvalId,
        agent: proposal
          ? {
              proposal,
              titles: Object.fromEntries(plan.steps.map((s) => [s.nodeId, s.title.slice(0, 255)])),
            }
          : null,
        commandHash: hash,
        approvedMicroUsd: input.total,
        snapshot: storeMediaKeys(doc),
      })
      .returning({ id: flowRuns.id });
    await pinRunRoute(tx, run.id);
    await tx.insert(steps).values(
      plan.steps.map((step, ordinal) => ({
        runId: run.id,
        nodeId: step.nodeId,
        ordinal,
        dependencies: step.upstreamNodeIds,
        phase: step.runStatus === "succeeded" ? ("skipped" as const) : ("waiting" as const),
        approvedMicroUsd: step.runStatus === "succeeded" ? 0 : step.microUsd!,
      })),
    );
    return run.id;
  });
}

const RECENT_RUNS = 20;

async function pendingProposal(tx: Tx, userId: string, projectId: string) {
  const latest = tx
    .select({ id: agentRuns.id })
    .from(agentRuns)
    .where(and(eq(agentRuns.userId, userId), eq(agentRuns.projectId, projectId)))
    .orderBy(desc(agentRuns.createdAt))
    .limit(1);
  const [event] = await tx
    .select({ payload: agentEvents.payload })
    .from(agentEvents)
    .where(
      and(
        eq(agentEvents.userId, userId),
        eq(agentEvents.projectId, projectId),
        inArray(agentEvents.runId, latest),
        eq(agentEvents.type, "flow_proposal"),
        sql`exists (select 1 from agent_events ack where ack.run_id=${agentEvents.runId} and ack.sequence>${agentEvents.sequence} and ack.type='tool_status' and ack.payload->>'status'='success' and ack.payload->>'toolCallId'=${agentEvents.payload}->>'toolCallId')`,
      ),
    )
    .orderBy(desc(agentEvents.sequence))
    .limit(1);
  if (!event) return;
  const parsed = requestFlowRunActionSchema.safeParse(event.payload);
  if (!parsed.success) return;
  const [accepted] = await tx
    .select({ id: flowRuns.id })
    .from(flowRuns)
    .where(
      and(
        eq(flowRuns.projectId, projectId),
        isNotNull(flowRuns.agent),
        eq(flowRuns.groupId, flowProposalKey(parsed.data)),
      ),
    );
  if (!accepted) return parsed.data;
}

export async function listFlowRuns(userId: string, projectId: string): Promise<FlowRunList> {
  const enabled = flowServerRunsEnabled(userId);
  return db.transaction(
    async (tx) => {
      const [p] = await tx
        .select({ revision: sql<number>`(${projects.canvasData}->>'revision')::int` })
        .from(projects)
        .where(projectWhere(userId, projectId));
      if (!p) reject("NOT_FOUND", 404);
      const runs = await tx
        .select({
          id: flowRuns.id,
          groupId: flowRuns.groupId,
          agent: flowRuns.agent,
          continued: flowRuns.continued,
          approvalId: flowRuns.approvalId,
          sequence: flowRuns.sequence,
          status: flowRuns.status,
          reason: flowRuns.reason,
          total: flowRuns.approvedMicroUsd,
          version: flowRuns.version,
          projectedRevision: flowRuns.projectedRevision,
        })
        .from(flowRuns)
        .where(and(eq(flowRuns.projectId, projectId), eq(flowRuns.userId, userId)))
        .orderBy(desc(isNull(flowRuns.finishedAt)), desc(flowRuns.sequence))
        .limit(RECENT_RUNS);
      const items = runs.length
        ? await tx
            .select({
              runId: steps.runId,
              nodeId: steps.nodeId,
              phase: steps.phase,
              attached: steps.attached,
              receipt: steps.receipt,
              errorCode: steps.errorCode,
              cap: steps.approvedMicroUsd,
              charged: generationTasks.chargedMicroUsd,
              reserved: sql<number>`coalesce(${generationTasks.reservedMicroUsd},0)`,
              hidden: generationTasks.deletedAt,
            })
            .from(steps)
            .leftJoin(
              generationTasks,
              and(
                eq(generationTasks.id, steps.id),
                eq(generationTasks.userId, userId),
                eq(generationTasks.projectId, projectId),
                eq(generationTasks.idempotencyKey, sql`${steps.submissionKey}::text`),
              ),
            )
            .where(
              inArray(
                steps.runId,
                runs.map((run) => run.id),
              ),
            )
            .orderBy(asc(steps.ordinal))
        : [];
      return {
        enabled,
        proposal: enabled ? await pendingProposal(tx, userId, projectId) : undefined,
        revision: p.revision,
        runs: runs.map(({ agent, continued, ...run }) => ({
          agent: agent && { titles: agent.titles, followUp: agent.proposal.followUp, continued },
          ...run,
          remainingMicroUsd: items.reduce(
            (sum, step) =>
              step.runId === run.id && (step.phase === "waiting" || step.phase === "prepared")
                ? sum + step.cap
                : sum,
            0,
          ),
          steps: items
            .filter((s) => s.runId === run.id)
            .map(({ hidden, receipt, cap, ...step }) => ({
              ...step,
              receipt: hidden ? null : resolveMediaKeys(receipt),
            })),
        })),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
export async function stopFlowRun(userId: string, projectId: string, id: string) {
  const scope = and(
    eq(flowRuns.id, id),
    eq(flowRuns.userId, userId),
    eq(flowRuns.projectId, projectId),
  );
  const [owned] = await db
    .select({ id: flowRuns.id })
    .from(flowRuns)
    .innerJoin(projects, eq(projects.id, flowRuns.projectId))
    .where(and(scope, projectWhere(userId, projectId)));
  if (!owned) reject("NOT_FOUND", 404);
  await db
    .update(flowRuns)
    .set({ status: "stopping", lease: null, leaseUntil: null, dueAt: due, version })
    .where(and(scope, eq(flowRuns.status, "active")));
}

function fence(c: Claim) {
  return and(
    eq(flowRuns.id, c.id),
    eq(flowRuns.lease, c.lease),
    gt(flowRuns.leaseUntil, sql`clock_timestamp()`),
    active,
  );
}
async function claimRun() {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: flowRuns.id, projectId: flowRuns.projectId, userId: flowRuns.userId })
      .from(flowRuns)
      .where(
        and(
          lte(flowRuns.dueAt, due),
          or(isNull(flowRuns.leaseUntil), lte(flowRuns.leaseUntil, due)),
        ),
      )
      .orderBy(asc(flowRuns.dueAt), asc(flowRuns.sequence))
      .limit(1)
      .for("update", { skipLocked: true });
    if (!row) return;
    const lease = randomUUID();
    await tx
      .update(flowRuns)
      .set({ lease, leaseUntil: sql`now()+interval '2 minutes'` })
      .where(eq(flowRuns.id, row.id));
    return { ...row, lease };
  });
}
async function release(tx: Tx, c: Claim, delay = 0) {
  await tx
    .update(flowRuns)
    .set({
      lease: null,
      leaseUntil: null,
      dueAt: sql`now()+${delay} * interval '1 second'`,
      version,
    })
    .where(fence(c));
}
function compatible(run: Run, doc: NodeFlowDocument, step: Step) {
  const base = resolveMediaKeys(run.snapshot!);
  const group = (graph: NodeFlowDocument) =>
    graph.groups?.find((g) => g.id === run.groupId)?.nodeIds;
  return (
    (run.agent !== null || canonicalFlowValue(group(base)) === canonicalFlowValue(group(doc))) &&
    flowStepMatches(base, doc, step.nodeId)
  );
}

async function finish(
  tx: Tx,
  run: Run,
  doc: NodeFlowDocument | null,
  all: Step[],
  checkpoint?: Checkpoint,
) {
  const receipts = all.flatMap((s) =>
    doc && s.receipt && flowStepMatches(resolveMediaKeys(run.snapshot!), doc, s.nodeId)
      ? [resolveMediaKeys(s.receipt)]
      : [],
  );
  const updated = doc && attachFlowResults(doc, receipts);
  let projectedRevision: number | null = null;
  let reviewRevision: number | undefined;
  if (doc && updated && updated !== doc) {
    projectedRevision = doc.revision + 1;
    const attached = receipts
      .filter((r) => updated.runs.some((a) => a.id === r.id))
      .map((r) => r.id);
    if (attached.length)
      await tx
        .update(steps)
        .set({ attached: true })
        .where(and(eq(steps.runId, run.id), inArray(steps.id, attached)));
    const [saved] = await tx
      .update(projects)
      .set({
        canvasData: storeMediaKeys({ ...updated, revision: projectedRevision }),
        canvasRevision: sql`${projects.canvasRevision}+1`,
        reviewRevision: sql`${projects.reviewRevision}+1`,
        updatedAt: new Date(),
      })
      .where(projectWhere(run.userId, run.projectId))
      .returning({ revision: projects.reviewRevision });
    reviewRevision = saved.revision;
  }
  if (doc && run.agent) {
    const { titles, proposal } = run.agent;
    const report: FlowAgentRunReport = {
      type: "flow_run",
      followUp: proposal.followUp,
      automaticRedo: proposal.automaticRedo,
      nodes: all.map((s) => {
        const node = { nodeId: s.nodeId, title: titles[s.nodeId] ?? "" };
        if (satisfied.includes(s.phase)) return { ...node, result: "succeeded" };
        if (s.phase === "blocked" || (s.phase === "cancelled" && !s.receipt))
          return { ...node, result: "not_started" };
        return {
          ...node,
          result: "failed",
          error: s.errorCode?.slice(0, 500) ?? "GENERATION_FAILED",
        };
      }),
    };
    await tx.insert(agentMessages).values({
      id: run.id,
      userId: run.userId,
      projectId: run.projectId,
      role: "user",
      content: [report],
    });
  }
  await checkpoint?.("projected", run.id);
  const status: FlowRunStatus =
    run.status === "stopping"
      ? "stopped"
      : run.reason
        ? "review"
        : all.every((s) => s.phase === "succeeded" || s.phase === "skipped")
          ? "completed"
          : all.some((s) => s.phase === "succeeded" || s.phase === "partial")
            ? "partial"
            : "failed";
  await tx
    .update(flowRuns)
    .set({
      status,
      reason: run.reason,
      projectedRevision,
      snapshot: null,
      finishedAt: new Date(),
      dueAt: null,
      lease: null,
      leaseUntil: null,
      version,
    })
    .where(eq(flowRuns.id, run.id));
  return reviewRevision;
}

async function reconcile(tx: Tx, run: Run, step: Step) {
  const [task] = await tx
    .select()
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.id, step.id),
        eq(generationTasks.idempotencyKey, step.submissionKey),
        eq(generationTasks.userId, run.userId),
        eq(generationTasks.projectId, run.projectId),
      ),
    );
  if (!task || !step.submission) throw new Error("Missing admitted flow task");
  if (task.status !== "succeeded" && task.status !== "failed" && task.status !== "cancelled")
    return false;
  const { balancePausedAt, ...sub } = step.submission;
  const results =
    task.deletedAt || task.reservationStatus === "refunded"
      ? []
      : (normalizeGenerationTaskResults(task.results) ?? []).filter(
          (r) => r.mediaType === nodeFlowRunMediaType(sub),
        );
  const status = task.status === "succeeded" && !results.length ? "failed" : task.status;
  const requested = sub.request.kind === "image" ? (sub.request.input.numberOfImages ?? 1) : 1;
  step.phase = status === "succeeded" && results.length < requested ? "partial" : status;
  step.errorCode = task.errorCode ?? (status === "failed" ? "GENERATION_FAILED" : null);
  step.receipt = task.deletedAt
    ? null
    : compactNodeFlowRun({
        ...sub,
        status,
        taskId: step.id,
        stateVersion: task.stateVersion,
        results,
        ...(step.errorCode && { errorCode: step.errorCode }),
      });
  await tx
    .update(steps)
    .set({
      phase: step.phase,
      errorCode: step.errorCode,
      receipt: storeMediaKeys(step.receipt),
      submission: null,
    })
    .where(eq(steps.id, step.id));
  return true;
}

async function prepare(c: Claim, checkpoint?: Checkpoint) {
  return db.transaction(async (tx) => {
    await lockUserForGenerationTx(tx, c.userId);
    const doc = await lockDocument(tx, c);
    const [run] = await tx.select().from(flowRuns).where(fence(c)).for("update");
    if (!run) return;
    const all = await tx
      .select()
      .from(steps)
      .where(eq(steps.runId, run.id))
      .orderBy(asc(steps.ordinal));
    if (!doc) run.status = "stopping";
    const admitted = all.find((s) => s.phase === "admitted");
    if (admitted && !(await reconcile(tx, run, admitted))) {
      await release(tx, c, 3);
      return run.status === "stopping" ? { kind: "cancel" as const, id: admitted.id } : undefined;
    }
    const waiting = all.filter((s) => s.phase === "waiting" || s.phase === "prepared");
    if (doc && waiting.some((s) => !compatible(run, doc, s))) run.reason = "FLOW_CHANGED";
    if (run.reason === balancePause) {
      const since = waiting.find((s) => s.phase === "prepared")?.submission?.balancePausedAt;
      if (run.status === "stopping" || (since && Date.now() - since < balanceTimeoutMs))
        run.reason = null;
    }
    for (const step of waiting) {
      if (
        run.status === "stopping" ||
        run.reason ||
        step.dependencies.some((id) => !satisfied.includes(all.find((s) => s.nodeId === id)!.phase))
      ) {
        step.phase = run.status === "stopping" ? "cancelled" : "blocked";
        await tx
          .update(steps)
          .set({ phase: step.phase, submission: null })
          .where(eq(steps.id, step.id));
        continue;
      }
      if (!step.submission) {
        const graph = resolveMediaKeys(run.snapshot!);
        for (const prev of all) {
          const output = prev.receipt?.results[0];
          if (!output || !prev.receipt) continue;
          const owner = graph.nodes.find((n) => n.id === prev.nodeId)!;
          owner.media = {
            id: output.mediaId,
            url: resolveMediaKeys(output).url,
            ...(prev.receipt.request.kind === "video" && {
              duration: prev.receipt.request.input.duration,
            }),
          };
        }
        try {
          step.submission = buildNodeFlowSubmission(
            graph,
            step.nodeId,
            c.projectId,
            step.id,
            !isSelfHostMode() || isDesktopCloud(),
          );
        } catch {
          step.phase = "failed";
          await tx
            .update(steps)
            .set({ phase: "failed", errorCode: "FLOW_INVALID_INPUT" })
            .where(eq(steps.id, step.id));
          continue;
        }
        await tx
          .update(steps)
          .set({ phase: "prepared", submission: step.submission })
          .where(eq(steps.id, step.id));
      }
      return { kind: "admit" as const, step };
    }
    const revision = await finish(tx, run, doc, all, checkpoint);
    return { kind: "finished" as const, revision };
  });
}

async function admit(c: Claim, step: Step, checkpoint?: Checkpoint) {
  const req =
    isSelfHostMode() && env.DB_DRIVER === "pglite"
      ? resolveMediaKeys(step.submission!.request)
      : step.submission!.request;
  const command =
    req.kind === "image"
      ? prepareFlowImageGeneration(req.input)(null)
      : req.kind === "video"
        ? prepareFlowVideoGeneration(req.input)(null)
        : req.kind === "image-edit" && req.operation === "angle"
          ? { type: "image_angle" as const, projectId: req.input.projectId, request: req.input }
          : reject("FLOW_INVALID_INPUT", 400);
  const result = await submitGenerationTask(
    { ...command, aiService: getDefaultAIService(), userId: c.userId, source: "ui" },
    {
      taskId: step.id,
      idempotencyKey: step.submissionKey,
      approvedMicroUsd: step.approvedMicroUsd,
      approvalIsCap: true,
      beforeReserve: async (tx) => {
        const doc = await lockDocument(tx, c);
        const [run] = await tx.select().from(flowRuns).where(fence(c)).for("update");
        if (run?.status !== "active") reject("STALE_LEASE");
        if (!doc || !compatible(run, doc, step)) reject("FLOW_CHANGED");
        const outstanding = await tx
          .select({ id: steps.id })
          .from(steps)
          .innerJoin(flowRuns, eq(steps.runId, flowRuns.id))
          .where(and(eq(flowRuns.userId, c.userId), active, eq(steps.phase, "admitted")))
          .limit(4);
        if (outstanding.length >= 4)
          throw new GenerationTaskSubmissionError(
            "Waiting for capacity",
            429,
            "ACTIVE_GENERATION_LIMIT_REACHED",
          );
        await tx.update(flowRuns).set({ version, reason: null }).where(eq(flowRuns.id, c.id));
        const [bound] = await tx
          .update(steps)
          .set({ phase: "admitted" })
          .where(
            and(
              eq(steps.id, step.id),
              eq(steps.runId, c.id),
              eq(steps.phase, "prepared"),
              eq(steps.approvedMicroUsd, step.approvedMicroUsd),
            ),
          )
          .returning();
        if (!bound || canonicalFlowValue(bound.submission) !== canonicalFlowValue(step.submission))
          reject("STALE_LEASE");
        await checkpoint?.("admission", step.id);
      },
    },
  );
  if (result.id !== step.id) reject("IDEMPOTENCY_KEY_REUSED");
}

async function afterAdmission(c: Claim, step: Step, error?: unknown) {
  await db.transaction(async (tx) => {
    const [run] = await tx.select().from(flowRuns).where(fence(c)).for("update");
    if (!run) return;
    const [stored] = await tx
      .select({ phase: steps.phase })
      .from(steps)
      .where(eq(steps.id, step.id));
    if (stored.phase === "admitted") return release(tx, c, 2);
    const problem = error instanceof GenerationTaskSubmissionError ? error : null;
    if (problem?.code === "CLOUD_SIGN_IN_REQUIRED" || problem?.code === "CLOUD_UNREACHABLE")
      return release(tx, c, 10);
    if (problem?.code === balancePause && step.submission) {
      if (!step.submission.balancePausedAt) {
        await tx
          .update(steps)
          .set({
            submission: { ...step.submission, balancePausedAt: Date.now() },
          })
          .where(eq(steps.id, step.id));
        await tx.update(flowRuns).set({ reason: balancePause }).where(eq(flowRuns.id, c.id));
      }
      return release(tx, c, 15);
    }
    if (problem?.status === 429) return release(tx, c, 10);
    if ((!problem || problem.status >= 500) && step.failures < 3) {
      await tx
        .update(steps)
        .set({ failures: step.failures + 1 })
        .where(eq(steps.id, step.id));
      return release(tx, c, 5 * 2 ** step.failures);
    }
    const code = problem?.code ?? "FLOW_UNAVAILABLE";
    appLogger.warn(
      { event: "flow_admission_rejected", runId: c.id, stepId: step.id, code },
      "Flow admission rejected",
    );
    if (problem?.status === 400) {
      if (run.reason === balancePause)
        await tx.update(flowRuns).set({ reason: null }).where(eq(flowRuns.id, c.id));
      await tx
        .update(steps)
        .set({ phase: "failed", errorCode: code, submission: null })
        .where(eq(steps.id, step.id));
    } else await tx.update(flowRuns).set({ reason: code }).where(eq(flowRuns.id, c.id));
    await release(tx, c);
  });
}

export async function advanceFlowRun(checkpoint?: Checkpoint) {
  const c = await claimRun();
  if (!c) return false;
  return resumeDesktopRun(c.id, async () => {
    const action = await prepare(c, checkpoint);
    if (action?.kind === "cancel") {
      const changed = await cancelGenerationTasks({ userId: c.userId, taskIds: [action.id] });
      if (isSelfHostMode())
        for (const task of changed)
          if (task.status === "cancelled") publishLocalTaskEvents(task, task.status);
    }
    if (action?.kind === "finished") {
      await checkpoint?.("finished", c.id);
      if (action.revision !== undefined)
        publishRealtimeEvent({
          kind: "project_review",
          projectId: c.projectId,
          revision: action.revision,
        });
    }
    if (action?.kind === "admit") {
      await checkpoint?.("prepared", action.step.id);
      try {
        await admit(c, action.step, checkpoint);
      } catch (error) {
        await afterAdmission(c, action.step, error);
        return true;
      }
      await checkpoint?.("admitted", action.step.id);
      await afterAdmission(c, action.step);
    }
    return true;
  });
}

const SWEEP_LANES = 4;
const SWEEP_INTERVAL_MS = 2500;
const DISABLED_SWEEP_TICKS = 12;

export async function reclaimDesktopFlowLeases() {
  if (!isSelfHostMode() || env.DB_DRIVER !== "pglite") return;
  await db
    .update(flowRuns)
    .set({ lease: null, leaseUntil: null, dueAt: due })
    .where(and(active, isNotNull(flowRuns.lease)));
}

export function startFlowSweep() {
  let running: Promise<void> | undefined;
  let stopped = false;
  let paused = false;
  async function lane() {
    for (let i = 0; i < 8 && !stopped && !paused; i++) if (!(await advanceFlowRun())) break;
  }
  async function pass() {
    const lanes = await Promise.allSettled(Array.from({ length: SWEEP_LANES }, lane));
    for (const result of lanes)
      if (result.status === "rejected")
        appLogger.error({ err: result.reason }, "Flow sweep failed");
  }
  function tick() {
    if (!running && !stopped && !paused)
      running = pass().finally(() => {
        running = undefined;
      });
  }
  let skipped = 0;
  const timer = setInterval(() => {
    if (env.FLOW_SERVER_RUNS === "false" && ++skipped < DISABLED_SWEEP_TICKS) return;
    skipped = 0;
    tick();
  }, SWEEP_INTERVAL_MS);
  timer.unref();
  tick();
  const stop = async () => {
    stopped = true;
    clearInterval(timer);
    await running;
  };
  return Object.assign(stop, {
    pause() {
      paused = true;
      return running;
    },
    resume() {
      paused = false;
      tick();
    },
  });
}
