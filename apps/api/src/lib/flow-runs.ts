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
  flowProposalNodeIds,
  flowProposalSchema,
  flowRegenerationBaselines,
  flowRunCaps,
  flowStepMatches,
  getFlowAgentNodeRevision,
  isFlowAudio,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
  nodeFlowRunMediaType,
  planNodeFlowGroupExecution,
  resolveNodeFlowAudioRequest,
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
  ttsRequests,
} from "../db/schema";
import { env } from "../env";
import { getDefaultAIService, getDefaultR2Service } from "../middleware/services";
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
import { lockUserForGenerationTx, retiredModelError } from "./generation-task-service-helpers";
import { appLogger } from "./logger";
import { resolveMediaKeys, storeMediaKeys } from "./media-storage-normalize";
import { refreshPricingTariffsIfStale } from "./pricing-tariffs-loader";
import { publishRealtimeEvent } from "./realtime-bus";
import { isSelfHostMode } from "./self-host-mode";
import { generateAudio } from "./tts-generation";
import {
  DEFAULT_TTS_BUDGET_LIMITS,
  decodeTtsStoredRequestKey,
  TTS_MAX_ATTEMPTS,
  TTS_PENDING_STALE_MS,
} from "./tts-requests";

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
const audioDeadlineMs = 20 * 60 * 1000;
const balanceTimeoutMs = 24 * 60 * 60 * 1000;
const satisfied: FlowStepPhase[] = ["succeeded", "partial", "skipped"];
const unfinished: FlowStepPhase[] = ["waiting", "prepared", "admitted"];
const maxOutstanding = 4;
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
    .for("no key update");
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
    const film = proposal?._type === "request_film_audio";
    const nodeIds = flowProposalNodeIds(input);
    if (film !== Boolean(input.nodeIds)) reject("FLOW_INVALID_INPUT", 400);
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
      const recorded = flowProposalSchema.safeParse(event?.payload);
      if (!recorded.success || canonicalFlowValue(recorded.data) !== canonicalFlowValue(proposal))
        reject("FLOW_CHANGED");
      if (film) {
        const bound = new Set(doc.timeline?.shots.map((shot) => shot.voiceoverNodeId));
        bound.add(doc.timeline?.audio?.musicNodeId);
        if (!nodeIds?.length || new Set(nodeIds).size !== nodeIds.length)
          reject("FLOW_INVALID_INPUT", 400);
        for (const id of nodeIds) {
          const node = doc.nodes.find((n) => n.id === id);
          if (!bound.has(id) || node?.type !== "audio" || !node.draft.audio) reject("FLOW_CHANGED");
        }
      } else {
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
    }
    const expected =
      film || proposal?.regenerate ? flowRegenerationBaselines(doc, nodeIds!) : undefined;
    if (canonicalFlowValue(baselines) !== canonicalFlowValue(expected)) reject("FLOW_CHANGED");
    if (!flowServerRunsEnabled(userId)) reject("FLOW_DISABLED");
    if (doc.revision !== input.revision) reject("FLOW_CHANGED");
    const plan = planNodeFlowGroupExecution(
      doc,
      proposal
        ? { id: groupId, title: "", nodeIds: nodeIds!, audio: film, regenerate: expected }
        : groupId,
      { billingEnabled: !isSelfHostMode() || isDesktopCloud() },
    );
    if (plan?.reasons.includes("modelRetired")) throw retiredModelError();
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
        dependencies: film ? [] : step.upstreamNodeIds,
        submission: film
          ? {
              kind: "audio" as const,
              nodeId: step.nodeId,
              input: resolveNodeFlowAudioRequest(
                doc,
                doc.nodes.find((node) => node.id === step.nodeId)!,
                !isSelfHostMode() || isDesktopCloud(),
              ).input,
            }
          : null,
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
  const parsed = flowProposalSchema.safeParse(event.payload);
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
              audioKey: ttsRequests.requestKey,
              audioStatus: ttsRequests.status,
              charged: generationTasks.chargedMicroUsd,
              reserved: sql`coalesce(${generationTasks.reservedMicroUsd},0)`.mapWith(Number),
              hidden: generationTasks.deletedAt,
            })
            .from(steps)
            .leftJoin(
              ttsRequests,
              and(eq(ttsRequests.userId, userId), eq(ttsRequests.id, steps.id)),
            )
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
            .map(({ hidden, receipt, cap, audioKey, audioStatus, ...step }) => {
              const cost = audioKey ? (decodeTtsStoredRequestKey(audioKey).chargeMicroUsd ?? 0) : 0;
              return {
                ...step,
                charged: audioStatus === "succeeded" ? cost : step.charged,
                reserved:
                  audioKey && step.phase === "admitted" && audioStatus !== "succeeded"
                    ? cost
                    : step.reserved,
                receipt: hidden ? null : resolveMediaKeys(receipt),
              };
            }),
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
type SweepLane = "audio" | "media";
const claimable = and(
  lte(flowRuns.dueAt, due),
  or(isNull(flowRuns.leaseUntil), lte(flowRuns.leaseUntil, due)),
);

async function claimRun(lane?: SweepLane) {
  const film = sql`${flowRuns.agent}->'proposal'->>'_type'`;
  const eligible =
    lane === "audio"
      ? sql`${film} = 'request_film_audio'`
      : lane === "media"
        ? sql`${film} is distinct from 'request_film_audio'`
        : undefined;
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: flowRuns.id, projectId: flowRuns.projectId, userId: flowRuns.userId })
      .from(flowRuns)
      .where(and(eligible, claimable))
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
  const snapshot = resolveMediaKeys(run.snapshot!);
  const receipts = all.flatMap((s) =>
    doc &&
    s.receipt &&
    (!isFlowAudio(s.receipt) || s.receipt.media) &&
    flowStepMatches(snapshot, doc, s.nodeId)
      ? [resolveMediaKeys(s.receipt)]
      : [],
  );
  const projection = doc && { ...doc, revision: doc.revision + 1 };
  const updated = projection && attachFlowResults(projection, receipts, snapshot);
  let projectedRevision: number | null = null;
  let reviewRevision: number | undefined;
  if (updated && updated !== projection) {
    projectedRevision = updated.revision;
    const attached = receipts
      .filter((r) =>
        isFlowAudio(r)
          ? updated.nodes.some((n) => n.id === r.nodeId && n.media?.id === r.media?.id)
          : updated.runs.some((a) => a.id === r.id),
      )
      .map((r) => r.nodeId);
    if (attached.length)
      await tx
        .update(steps)
        .set({ attached: true })
        .where(and(eq(steps.runId, run.id), inArray(steps.nodeId, attached)));
    const [saved] = await tx
      .update(projects)
      .set({
        canvasData: storeMediaKeys(updated),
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
      automaticRedo: proposal._type === "request_flow_run" ? proposal.automaticRedo : undefined,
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

async function endAudioStep(tx: Tx, step: Step, phase: FlowStepPhase, errorCode: string | null) {
  step.phase = phase;
  step.errorCode = errorCode;
  if (phase !== "succeeded") {
    await tx
      .update(ttsRequests)
      .set({
        status: "failed",
        completedAt: new Date(),
        errorCode: errorCode ?? "CANCELLED",
        providerAudioUrl: null,
      })
      .where(and(eq(ttsRequests.id, step.id), inArray(ttsRequests.status, ["pending", "failed"])));
    if (phase === "failed") step.receipt = { kind: "audio", nodeId: step.nodeId, media: null };
  }
  await tx
    .update(steps)
    .set({ phase, errorCode, submission: null, receipt: step.receipt })
    .where(eq(steps.id, step.id));
}

async function reconcile(tx: Tx, run: Run, step: Step) {
  if (isFlowAudio(step.submission)) {
    const [request] = await tx
      .select()
      .from(ttsRequests)
      .where(and(eq(ttsRequests.id, step.id), eq(ttsRequests.userId, run.userId)));
    if (!request) throw new Error("Missing admitted audio request");
    if (request.status === "succeeded") {
      if (
        !isFlowAudio(step.receipt) ||
        !step.receipt.media ||
        request.assetId !== step.receipt.media.id
      )
        throw new Error("Missing audio receipt");
      await endAudioStep(tx, step, "succeeded", null);
    } else if (Date.now() - request.createdAt.getTime() >= audioDeadlineMs) {
      await endAudioStep(tx, step, "failed", "AUDIO_TASK_TIMEOUT");
    } else if (
      request.status === "failed" &&
      (!request.providerAudioUrl || request.attemptCount >= TTS_MAX_ATTEMPTS)
    ) {
      await endAudioStep(tx, step, "failed", request.errorCode ?? "GENERATION_FAILED");
    } else if (
      request.status === "pending" &&
      !request.providerAudioUrl &&
      Date.now() - request.lastAttemptAt.getTime() >= TTS_PENDING_STALE_MS
    ) {
      await endAudioStep(tx, step, "failed", "AUDIO_SUBMIT_UNKNOWN");
    } else return false;
    return true;
  }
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

async function prepareAudio(tx: Tx, run: Run, doc: NodeFlowDocument | null, all: Step[]) {
  const snapshot = resolveMediaKeys(run.snapshot!);
  const candidates: Step[] = [];
  const stopping = run.status === "stopping";
  const expired = all.some(
    (step) =>
      step.submission?.balancePausedAt &&
      Date.now() - step.submission.balancePausedAt >= balanceTimeoutMs,
  );
  run.reason = stopping ? null : expired ? balancePause : null;
  for (const step of all) {
    if (step.phase === "admitted") await reconcile(tx, run, step);
    const changed = doc && !flowStepMatches(snapshot, doc, step.nodeId);
    if (!stopping && (changed || step.errorCode === "FLOW_CHANGED")) run.reason = "FLOW_CHANGED";
    if (step.errorCode === "QUOTE_CHANGED" && !stopping) run.reason = "QUOTE_CHANGED";
    if (!["waiting", "prepared", "admitted"].includes(step.phase)) continue;
    if (stopping) await endAudioStep(tx, step, "cancelled", null);
    else if (changed || expired)
      await endAudioStep(tx, step, "blocked", changed ? "FLOW_CHANGED" : balancePause);
    else candidates.push(step);
  }
  const priority = (s: Step) =>
    s.phase === "admitted"
      ? 0
      : isFlowAudio(s.submission) && "durationSeconds" in s.submission.input
        ? 1
        : 2;
  const batch = candidates
    .sort((a, b) => priority(a) - priority(b))
    .slice(0, DEFAULT_TTS_BUDGET_LIMITS.maxInFlight);
  const waiting = batch.filter((s) => s.phase === "waiting");
  if (waiting.length)
    await tx
      .update(steps)
      .set({ phase: "prepared" })
      .where(
        inArray(
          steps.id,
          waiting.map((s) => s.id),
        ),
      );
  return batch;
}

async function runAudioStep(c: Claim, step: Step, checkpoint?: Checkpoint) {
  const sub = step.submission;
  if (!isFlowAudio(sub)) throw new Error("Missing audio submission");
  await checkpoint?.("prepared", step.id);
  const result = await generateAudio(
    c.userId,
    { ...sub.input, approvedMicroUsd: step.approvedMicroUsd, requestKey: step.submissionKey },
    getDefaultR2Service(),
    {
      requestId: step.id,
      async admitted(tx) {
        const doc = await lockDocument(tx, c);
        const [run] = await tx.select().from(flowRuns).where(fence(c)).for("update");
        if (run?.status !== "active") reject("STALE_LEASE");
        if (!doc || !compatible(run, doc, step)) reject("FLOW_CHANGED");
        await tx
          .update(steps)
          .set({
            phase: "admitted",
            submission: { kind: "audio", nodeId: step.nodeId, input: sub.input },
          })
          .where(eq(steps.id, step.id));
        await checkpoint?.("admission", step.id);
      },
      async completed(tx, result) {
        const [run] = await tx
          .select({ createdAt: ttsRequests.createdAt })
          .from(flowRuns)
          .innerJoin(ttsRequests, eq(ttsRequests.id, step.id))
          .where(fence(c))
          .for("update");
        if (!run) reject("STALE_LEASE");
        if (Date.now() - run.createdAt.getTime() >= audioDeadlineMs) reject("AUDIO_TASK_TIMEOUT");
        const media = {
          id: result.assetId,
          url: result.url,
          ...(result.durationSeconds && { duration: result.durationSeconds }),
        };
        await tx
          .update(steps)
          .set({ receipt: storeMediaKeys({ kind: "audio" as const, nodeId: step.nodeId, media }) })
          .where(eq(steps.id, step.id));
      },
    },
  );
  await checkpoint?.("admitted", step.id);
  return result;
}

async function advanceAudio(
  c: Claim,
  batch: Step[],
  checkpoint?: Checkpoint,
  shutdown?: AbortSignal,
) {
  if (shutdown?.aborted) return;
  const renewal = setInterval(() => {
    void db
      .update(flowRuns)
      .set({ leaseUntil: sql`now()+interval '2 minutes'` })
      .where(fence(c))
      .catch((err) => appLogger.error({ err, runId: c.id }, "Audio lease renewal failed"));
  }, 40000);
  renewal.unref();
  const stopRenewing = () => clearInterval(renewal);
  shutdown?.addEventListener("abort", stopRenewing, { once: true });
  const results = await Promise.allSettled(
    batch.map((step) => runAudioStep(c, step, checkpoint)),
  ).finally(() => {
    stopRenewing();
    shutdown?.removeEventListener("abort", stopRenewing);
  });
  await db.transaction(async (tx) => {
    await lockUserForGenerationTx(tx, c.userId);
    const [run] = await tx.select().from(flowRuns).where(fence(c)).for("update");
    if (!run) return;
    const stored = await tx
      .select()
      .from(steps)
      .where(
        inArray(
          steps.id,
          batch.map((s) => s.id),
        ),
      );
    let delay = 0;
    let paused = false;
    let limited = false;
    let polling = false;
    for (const [index, outcome] of results.entries()) {
      const step = stored.find((s) => s.id === batch[index].id)!;
      if (step.phase === "admitted" && (await reconcile(tx, run, step))) continue;
      if (outcome.status === "rejected") {
        if (
          outcome.reason instanceof GenerationTaskSubmissionError &&
          outcome.reason.code === "FLOW_CHANGED"
        ) {
          await endAudioStep(tx, step, "blocked", "FLOW_CHANGED");
          continue;
        }
        appLogger.error({ err: outcome.reason, stepId: step.id }, "Flow audio request failed");
      }
      const result =
        outcome.status === "fulfilled"
          ? outcome.value
          : { kind: "error" as const, status: 500, code: "FLOW_UNAVAILABLE", details: undefined };
      if (
        result.kind === "pending" ||
        (result.kind === "error" && result.code === "TTS_IN_PROGRESS")
      ) {
        polling = true;
        continue;
      }
      if (result.kind !== "error") continue;
      if (result.code === balancePause && step.submission) {
        paused = true;
        if (!step.submission.balancePausedAt)
          await tx
            .update(steps)
            .set({ submission: { ...step.submission, balancePausedAt: Date.now() } })
            .where(eq(steps.id, step.id));
        delay = Math.max(delay, 15);
      } else if (result.code === "RATE_LIMITED") {
        limited = true;
        delay = Math.max(
          delay,
          result.details?.window === "in-flight"
            ? 3
            : Number(result.details?.retryAfterSeconds ?? 10),
        );
      } else if (result.status >= 500 && step.failures < 3) {
        await tx
          .update(steps)
          .set({ failures: step.failures + 1 })
          .where(eq(steps.id, step.id));
        delay = Math.max(delay, 5 * 2 ** step.failures);
      } else await endAudioStep(tx, step, "failed", result.code);
    }
    await tx
      .update(flowRuns)
      .set({ reason: paused ? balancePause : limited ? "RATE_LIMITED" : null })
      .where(eq(flowRuns.id, c.id));
    const progress = stored.some((step) => step.phase === "succeeded" || step.phase === "failed");
    const waitForPoll = polling && (!progress || delay > 0);
    await release(tx, c, waitForPoll ? 3 : Math.min(60, delay));
  });
}

async function prepare(c: Claim, checkpoint?: Checkpoint) {
  return db.transaction(async (tx) => {
    const balance = await getLockedBalanceMicroUsd(tx, c.userId);
    const doc = await lockDocument(tx, c);
    const [run] = await tx.select().from(flowRuns).where(fence(c)).for("update");
    if (!run) return;
    const all = await tx
      .select()
      .from(steps)
      .where(eq(steps.runId, run.id))
      .orderBy(asc(steps.ordinal));
    if (!doc) run.status = "stopping";
    if (run.agent?.proposal._type === "request_film_audio") {
      const batch = await prepareAudio(tx, run, doc, all);
      if (batch.length) return { kind: "audio" as const, batch };
      const revision = await finish(tx, run, doc, all, checkpoint);
      return { kind: "finished" as const, revision };
    }
    const inFlight: string[] = [];
    for (const step of all)
      if (step.phase === "admitted" && !(await reconcile(tx, run, step))) inFlight.push(step.id);
    const waiting = all.filter((s) => s.phase === "waiting" || s.phase === "prepared");
    if (doc && waiting.some((s) => !compatible(run, doc, s))) run.reason = "FLOW_CHANGED";
    if (run.reason === balancePause) {
      const paused = waiting.find((s) => s.submission?.balancePausedAt);
      const since = paused?.submission?.balancePausedAt;
      if (run.status === "stopping") run.reason = null;
      else if (paused && since && Date.now() - since < balanceTimeoutMs) {
        if (balance < paused.approvedMicroUsd) {
          await release(tx, c, inFlight.length ? 3 : 15);
          return;
        }
        run.reason = null;
      }
    }
    const ready: Step[] = [];
    for (const step of waiting) {
      const sources = step.dependencies.map((id) => all.find((s) => s.nodeId === id)!.phase);
      if (
        run.status === "stopping" ||
        run.reason ||
        sources.some((phase) => !satisfied.includes(phase) && !unfinished.includes(phase))
      ) {
        step.phase = run.status === "stopping" ? "cancelled" : "blocked";
        await tx
          .update(steps)
          .set({ phase: step.phase, submission: null })
          .where(eq(steps.id, step.id));
        continue;
      }
      if (sources.every((phase) => satisfied.includes(phase))) ready.push(step);
    }
    const next = ready.find((s) => s.phase === "prepared") ?? ready[0];
    if (next && inFlight.length < maxOutstanding) {
      const step = next;
      if (!step.submission) {
        const graph = resolveMediaKeys(run.snapshot!);
        for (const prev of all) {
          if (isFlowAudio(prev.receipt)) continue;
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
          await release(tx, c);
          return;
        }
        await tx
          .update(steps)
          .set({ phase: "prepared", submission: step.submission })
          .where(eq(steps.id, step.id));
      }
      return { kind: "admit" as const, step };
    }
    if (inFlight.length) {
      if (run.reason)
        await tx.update(flowRuns).set({ reason: run.reason }).where(eq(flowRuns.id, run.id));
      await release(tx, c, 3);
      return run.status === "stopping" ? { kind: "cancel" as const, ids: inFlight } : undefined;
    }
    const revision = await finish(tx, run, doc, all, checkpoint);
    return { kind: "finished" as const, revision };
  });
}

async function admit(c: Claim, step: Step, checkpoint?: Checkpoint) {
  if (!step.submission || isFlowAudio(step.submission)) reject("FLOW_INVALID_INPUT", 400);
  const req =
    isSelfHostMode() && env.DB_DRIVER === "pglite"
      ? resolveMediaKeys(step.submission.request)
      : step.submission.request;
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
          .where(
            and(
              eq(flowRuns.userId, c.userId),
              active,
              eq(steps.phase, "admitted"),
              sql`${steps.submission}->>'kind' is distinct from 'audio'`,
            ),
          )
          .limit(maxOutstanding);
        if (outstanding.length >= maxOutstanding)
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
    if (stored.phase === "admitted") return release(tx, c);
    const problem = error instanceof GenerationTaskSubmissionError ? error : null;
    if (problem?.code === "CLOUD_SIGN_IN_REQUIRED" || problem?.code === "CLOUD_UNREACHABLE")
      return release(tx, c, 10);
    if (problem?.code === balancePause && step.submission) {
      if (!step.submission.balancePausedAt)
        await tx
          .update(steps)
          .set({
            submission: { ...step.submission, balancePausedAt: Date.now() },
          })
          .where(eq(steps.id, step.id));
      await tx.update(flowRuns).set({ reason: balancePause }).where(eq(flowRuns.id, c.id));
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

export async function advanceFlowRun(
  checkpoint?: Checkpoint,
  lane?: SweepLane,
  shutdown?: AbortSignal,
) {
  const c = await claimRun(lane);
  if (!c) return false;
  return resumeDesktopRun(c.id, async () => {
    const action = await prepare(c, checkpoint);
    if (action?.kind === "cancel") {
      const changed = await cancelGenerationTasks({ userId: c.userId, taskIds: action.ids });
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
    if (action?.kind === "audio") await advanceAudio(c, action.batch, checkpoint, shutdown);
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

const SWEEP_LANES: SweepLane[] = ["media", "media", "media", "media", "audio", "audio"];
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
  const running = new Map<number, Promise<void>>();
  const shutdown = new AbortController();
  let probe: Promise<void> | undefined;
  let stopped = false;
  let paused = false;
  async function runLane(lane: SweepLane) {
    for (let i = 0; i < 8 && !stopped && !paused; i++)
      if (!(await advanceFlowRun(undefined, lane, shutdown.signal))) break;
  }
  function startLanes() {
    if (stopped || paused) return;
    SWEEP_LANES.forEach((lane, index) => {
      if (running.has(index)) return;
      running.set(
        index,
        runLane(lane)
          .catch((err) => appLogger.error({ err }, "Flow sweep failed"))
          .finally(() => running.delete(index)),
      );
    });
  }
  async function probeIdleSweep() {
    const rows = await db.execute(sql`select 1 from ${flowRuns} where ${claimable} limit 1`);
    if (rows.length) startLanes();
  }
  function tick() {
    if (stopped || paused || probe) return;
    if (running.size) return startLanes();
    probe = probeIdleSweep()
      .catch((err) => appLogger.error({ err }, "Flow sweep failed"))
      .finally(() => {
        probe = undefined;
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
  const drain = async () => {
    await Promise.all([probe, ...running.values()]);
  };
  const stop = async () => {
    stopped = true;
    clearInterval(timer);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      drain(),
      new Promise<void>((resolve) => {
        timeout = setTimeout(() => {
          shutdown.abort();
          resolve();
        }, 5000);
      }),
    ]).finally(() => clearTimeout(timeout));
  };
  return Object.assign(stop, {
    pause() {
      paused = true;
      return drain();
    },
    resume() {
      paused = false;
      tick();
    },
  });
}
