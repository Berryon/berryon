import { randomUUID } from "node:crypto";
import {
  type DeliverableStatus,
  deliverableToolInputSchema,
  legacyCreditsToMicroUsd,
} from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../../../db";
import {
  agentEvents,
  agentMessages,
  agentRuns,
  aiImages,
  deliverableAttempts,
  deliverables,
  generationTasks,
  projects,
} from "../../../db/schema";
import type { Attempt, ExpectedSlot, Pack } from "../../../db/schema-deliverables";
import type { AgentModelSessionRequest } from "../../../lib/agent-model/types";
import { getMicroUsdToReserve } from "../../../lib/generation-task-pricing";
import { fingerprint, quoteSignature, reject, requireEnabled, verifyBindings } from "./plan";
import { describeProgress, progressInstructions, progressMessage } from "./progress";
import { describeSlot, nextEligible, type Predecessor, quotePredecessors } from "./slot-plan";

/** A slot's approved price. Slots quoted before the USD switch carry legacy credits. */
export function slotMicroUsd(slot: Pick<ExpectedSlot, "microUsd" | "credits">): number {
  return slot.microUsd ?? legacyCreditsToMicroUsd(slot.credits ?? 0);
}

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Scope = { deliverableId: string; userId: string; projectId: string };
export async function lockPack(tx: Tx, scope: Scope) {
  const [row] = await tx
    .select({ pack: deliverables })
    .from(deliverables)
    .innerJoin(
      projects,
      and(
        eq(projects.id, deliverables.projectId),
        eq(projects.userId, deliverables.userId),
        isNull(projects.deletedAt),
      ),
    )
    .where(
      and(
        eq(deliverables.id, scope.deliverableId),
        eq(deliverables.userId, scope.userId),
        eq(deliverables.projectId, scope.projectId),
      ),
    )
    .for("update", { of: deliverables });
  if (!row) reject("Deliverable unavailable", "NOT_FOUND", 404);
  return row.pack;
}
async function asset(tx: Tx, pack: Pack, id: string) {
  const [row] = await tx
    .select()
    .from(aiImages)
    .where(
      and(
        eq(aiImages.id, id),
        eq(aiImages.userId, pack.userId),
        eq(aiImages.projectId, pack.projectId),
        eq(aiImages.mediaType, "image"),
        eq(aiImages.status, "completed"),
      ),
    );
  if (!row?.r2Url || !row.r2Key || row.width < 1 || row.height < 1 || row.fileSize < 1) return null;
  return row;
}
async function predecessors(tx: Tx, pack: Pack, slot: ExpectedSlot) {
  const deps: Predecessor[] = [];
  for (const key of slot.dependsOn) {
    const pred = pack.slots.find((s) => s.key === key);
    const image = pred?.acceptedAssetId && (await asset(tx, pack, pred.acceptedAssetId));
    if (!pred || !image) reject("Predecessor result unavailable", "CONFLICT", 409);
    const [accepted] = await tx
      .select({ id: deliverableAttempts.id })
      .from(deliverableAttempts)
      .where(
        and(
          eq(deliverableAttempts.deliverableId, pack.id),
          eq(deliverableAttempts.slotKey, key),
          eq(deliverableAttempts.resultAssetId, image.id),
        ),
      );
    if (!accepted) reject("Predecessor is not an accepted slot result", "CONFLICT", 409);
    const isCutout =
      pack.snapshot.slots.find((s) => s.key === pred.role)?.composition?.template ===
      "cutout-white";
    const plateUrl = image.r2Url.replace(/\/([^/]+)\/(\d+)$/, "/$1-plate/$2");
    deps.push({
      url: image.r2Url,
      assetId: image.id,
      plateUrl,
      cutoutUrl: isCutout ? plateUrl : undefined,
    });
  }
  return deps;
}
export async function verifyClaimInputs(tx: Tx, pack: Pack, slot: ExpectedSlot, attempt: Attempt) {
  await verifyBindings(pack.userId, pack.snapshot, pack.bindings, pack.projectId, tx);
  const deps = await predecessors(tx, pack, slot);
  const lineage = Object.fromEntries(
    slot.dependsOn.map((key, index) => [key, deps[index]!.assetId]),
  );
  const { request, render } = describeSlot(
    pack.snapshot,
    pack.bindings,
    pack.direction,
    slot,
    deps,
  );
  if (fingerprint({ request, render, lineage }) !== attempt.fingerprint)
    reject("Approved slot inputs changed", "QUOTE_CHANGED", 409);
}
export async function claimTool(scope: Scope, lease: string, input: unknown, toolCallId: string) {
  const call = deliverableToolInputSchema.parse(input);
  if (call.deliverableId !== scope.deliverableId) reject("Unexpected deliverable");
  return db.transaction(async (tx) => {
    const pack = await lockPack(tx, scope);
    if (pack.lease !== lease || !pack.leaseUntil || pack.leaseUntil <= new Date())
      reject("Continuation lease expired", "CONFLICT", 409);
    const running = pack.slots.find((s) => s.state === "running");
    if (running?.key === call.slotKey) {
      const [existing] = await tx
        .select()
        .from(deliverableAttempts)
        .where(
          and(
            eq(deliverableAttempts.deliverableId, pack.id),
            eq(deliverableAttempts.slotKey, call.slotKey),
            eq(deliverableAttempts.number, running.attempt),
          ),
        );
      if (existing) return existing;
    }
    const slot = nextEligible(pack.slots);
    if (!slot || slot.key !== call.slotKey) reject("Slot is not eligible", "CONFLICT", 409);
    await verifyBindings(pack.userId, pack.snapshot, pack.bindings, pack.projectId, tx);
    const deps = await predecessors(tx, pack, slot);
    const { request, render } = describeSlot(
      pack.snapshot,
      pack.bindings,
      pack.direction,
      slot,
      deps,
    );
    const lineage = Object.fromEntries(slot.dependsOn.map((k, i) => [k, deps[i]!.assetId]));
    if (slot.approvedLineage && fingerprint(lineage) !== fingerprint(slot.approvedLineage))
      reject("Slot inputs changed", "QUOTE_CHANGED", 409);
    const id = randomUUID(),
      idempotencyKey = `deliverable:${pack.id}:${slot.key}:${slot.attempt}`;
    const [attempt] = await tx
      .insert(deliverableAttempts)
      .values({
        id,
        deliverableId: pack.id,
        slotKey: slot.key,
        number: slot.attempt,
        idempotencyKey,
        fingerprint: fingerprint({ request, render, lineage }),
        request,
        lineage,
        microUsd: slotMicroUsd(slot),
        metadata: {
          agent: { runId: pack.id, toolCallId, toolName: "generate_image" },
          deliverable: { id: pack.id, slotKey: slot.key, render },
        },
      })
      .returning();
    slot.state = "running";
    slot.failureReason = null;
    await tx
      .update(deliverables)
      .set({ slots: pack.slots, modelFailures: 0 })
      .where(eq(deliverables.id, pack.id));
    await publishProgress(tx, pack);
    return attempt!;
  });
}
export async function statusTx(tx: Tx, pack: Pack): Promise<DeliverableStatus> {
  const attempts = await tx
    .select({
      id: deliverableAttempts.id,
      slotKey: deliverableAttempts.slotKey,
      number: deliverableAttempts.number,
      resultAssetId: deliverableAttempts.resultAssetId,
      metadata: deliverableAttempts.metadata,
    })
    .from(deliverableAttempts)
    .where(eq(deliverableAttempts.deliverableId, pack.id));
  const slots: DeliverableStatus["slots"] = [];
  for (const s of pack.slots) {
    const image = s.acceptedAssetId && (await asset(tx, pack, s.acceptedAssetId));
    const ext =
      image &&
      (
        {
          "image/jpeg": "jpg",
          "image/png": "png",
          "image/webp": "webp",
          "image/gif": "gif",
          "image/avif": "avif",
        } as Record<string, string>
      )[image.mimeType];
    const artifact =
      image && ext
        ? {
            assetId: image.id,
            url: image.r2Url,
            mimeType: image.mimeType,
            filename: `${s.role}-${s.index}.${ext}`,
            width: image.width,
            height: image.height,
          }
        : null;
    let state: DeliverableStatus["slots"][number]["state"] = s.state;
    if (state === "ready" && !artifact) state = "failed";
    if (
      state === "pending" &&
      s.dependsOn.some((k) => !pack.slots.find((p) => p.key === k)?.acceptedAssetId)
    )
      state = "blocked";
    const spec = pack.snapshot.slots.find((v) => v.key === s.role)!;
    const accepted =
      artifact && attempts.find((a) => a.slotKey === s.key && a.resultAssetId === artifact.assetId);
    const render = accepted ? accepted.metadata.deliverable?.render : undefined;
    const source = pack.bindings.visual?.[0];
    const recordedCampaign =
      render?.template === "campaign" &&
      typeof source === "object" &&
      render.overlayUrl === source.resource &&
      render.text.length === 2 &&
      render.text[0] === pack.bindings.copy?.[0] &&
      render.text[1] === pack.bindings.date?.[0] &&
      render.width === artifact?.width &&
      render.height === artifact.height;
    slots.push({
      ...(recordedCampaign && { composition: "campaign-source-and-type" as const }),
      slotKey: s.key,
      name: spec.name,
      finalPixels: spec.finalPixels,
      state,
      attempt: s.attempt,
      taskId: attempts.find((a) => a.slotKey === s.key && a.number === s.attempt)?.id ?? null,
      failureReason: s.failureReason,
      microUsd: slotMicroUsd(s),
      dependsOn: s.dependsOn,
      artifact,
    });
  }
  const complete = slots.every((s) => s.artifact !== null);
  return {
    deliverableId: pack.id,
    projectId: pack.projectId,
    runId: pack.id,
    submissionId: pack.submissionId,
    skillId: pack.snapshot.id,
    version: pack.snapshot.version,
    title: pack.snapshot.title,
    complete,
    slots,
    manifest: complete ? slots.flatMap((s) => (s.artifact ? [s.artifact] : [])) : [],
  };
}
export function loadProjectDeliverables(
  input: { projectId: string; deliverableId?: string },
  userId: string,
) {
  return db.transaction(
    async (tx) => {
      const packs = await tx
        .select({ pack: deliverables })
        .from(deliverables)
        .innerJoin(
          projects,
          and(
            eq(projects.id, deliverables.projectId),
            eq(projects.userId, deliverables.userId),
            isNull(projects.deletedAt),
          ),
        )
        .where(
          and(
            eq(deliverables.projectId, input.projectId),
            eq(deliverables.userId, userId),
            input.deliverableId ? eq(deliverables.id, input.deliverableId) : undefined,
          ),
        )
        .orderBy(deliverables.createdAt);
      return Promise.all(packs.map(({ pack }) => statusTx(tx, pack)));
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
export async function refreshProgress(
  request: AgentModelSessionRequest,
  projectId: string,
  userId: string,
) {
  if (!request.deliverableLedger) return;
  const previous = progressInstructions(request.deliverableLedger);
  const ledger = (await loadProjectDeliverables({ projectId }, userId)).map(describeProgress);
  const current = progressInstructions(ledger);
  request.deliverableLedger = ledger;
  request.system = request.system.map((block) =>
    block.text === previous ? { ...block, text: current } : block,
  );
}
export async function reconcile(tx: Tx, pack: Pack) {
  const attempts = await tx
    .select()
    .from(deliverableAttempts)
    .where(
      and(
        eq(deliverableAttempts.deliverableId, pack.id),
        isNull(deliverableAttempts.resultAssetId),
      ),
    );
  let changed = false;
  for (const attempt of attempts) {
    const slot = pack.slots.find((s) => s.key === attempt.slotKey);
    if (!slot) continue;
    const [task] = await tx
      .select()
      .from(generationTasks)
      .where(
        and(
          eq(generationTasks.id, attempt.id),
          eq(generationTasks.idempotencyKey, attempt.idempotencyKey),
          eq(generationTasks.userId, pack.userId),
          eq(generationTasks.projectId, pack.projectId),
          eq(generationTasks.source, "agent"),
        ),
      );
    if (!task || !["succeeded", "failed", "cancelled"].includes(task.status)) continue;
    if (attempt.settledAt && task.status !== "succeeded") continue;
    const result =
      task.status === "succeeded" && !task.deletedAt && task.results?.length === 1
        ? task.results[0]
        : null;
    const image = result && (await asset(tx, pack, result.mediaId));
    const expected = pack.snapshot.slots.find((s) => s.key === slot.role)?.finalPixels;
    const valid =
      image &&
      image.r2Url === result?.url &&
      (!expected || (image.width === expected.width && image.height === expected.height));
    const failureReason = valid ? null : (task.errorMessage ?? "Materialized result unavailable");
    if (attempt.settledAt && attempt.failureReason === failureReason && !valid) continue;
    await tx
      .update(deliverableAttempts)
      .set({
        resultAssetId: valid ? image.id : null,
        failureReason,
        settledAt: new Date(),
      })
      .where(eq(deliverableAttempts.id, attempt.id));
    if (slot.attempt !== attempt.number || (slot.state !== "running" && slot.state !== "failed"))
      continue;
    if (valid) slot.acceptedAssetId = image.id;
    slot.state = valid ? "ready" : "failed";
    slot.failureReason = failureReason;
    changed = true;
  }
  if (changed) {
    await tx.update(deliverables).set({ slots: pack.slots }).where(eq(deliverables.id, pack.id));
    await publishProgress(tx, pack);
  }
}
export async function publishProgress(tx: Tx, pack: Pack) {
  const status = await statusTx(tx, pack);
  const [run] = await tx
    .select({
      assistantMessageId: agentRuns.assistantMessageId,
      userContent: agentMessages.content,
    })
    .from(agentRuns)
    .leftJoin(agentMessages, eq(agentRuns.userMessageId, agentMessages.id))
    .where(
      and(
        eq(agentRuns.id, pack.id),
        eq(agentRuns.userId, pack.userId),
        eq(agentRuns.projectId, pack.projectId),
      ),
    );
  const first = run?.userContent?.[0];
  const zh = first && "conversationLanguage" in first && first.conversationLanguage?.tag === "zh";
  const message = [
    progressMessage(
      describeProgress(status),
      zh ? { tag: "zh", name: "Chinese", source: "history" } : undefined,
    ),
    ...status.slots.flatMap((slot) =>
      slot.failureReason
        ? [
            zh
              ? `${slot.name["zh-CN"]}：${slot.failureReason}`
              : `${slot.name.en}: ${slot.failureReason}`,
          ]
        : [],
    ),
  ].join("\n");
  if (run?.assistantMessageId)
    await tx
      .update(agentMessages)
      .set({ content: [{ type: "text", content: message }] })
      .where(
        and(
          eq(agentMessages.id, run.assistantMessageId),
          eq(agentMessages.projectId, pack.projectId),
          eq(agentMessages.userId, pack.userId),
        ),
      );
  await tx.insert(agentEvents).values({
    runId: pack.id,
    projectId: pack.projectId,
    userId: pack.userId,
    type: "text_segment",
    payload: { role: "assistant", text: message },
  });
}
export async function redo(scope: Scope, slotKey: string, token?: string) {
  requireEnabled();
  return db.transaction(async (tx) => {
    const pack = await lockPack(tx, scope);
    const slot = pack.slots.find((s) => s.key === slotKey);
    if (!slot) reject("Unknown slot");
    if (token && slot.retryToken === token)
      return {
        microUsd: slotMicroUsd(slot),
        quoteToken: token,
        expiresAt: new Date(Number(token.split(".")[0])).toISOString(),
      };
    if (
      !["ready", "failed", "paused"].includes(slot.state) ||
      pack.slots.some((s) => s.state === "running")
    )
      reject("Slot is busy", "CONFLICT", 409);
    await verifyBindings(pack.userId, pack.snapshot, pack.bindings, pack.projectId, tx);
    const deps = await predecessors(tx, pack, slot);
    const { request } = describeSlot(pack.snapshot, pack.bindings, pack.direction, slot, deps);
    const microUsd = await getMicroUsdToReserve(request);
    const quote = quoteSignature(
      {
        scope,
        slotKey,
        version: pack.snapshot.version,
        attempt: slot.attempt + 1,
        microUsd,
        lineage: deps.map((d) => d.assetId),
      },
      token,
    );
    if (token) {
      slot.approvedLineage = Object.fromEntries(
        slot.dependsOn.map((key, i) => [key, deps[i]!.assetId]),
      );
      slot.retryToken = token;
      slot.attempt++;
      slot.state = "pending";
      slot.microUsd = microUsd;
      slot.failureReason = null;
      await tx
        .update(deliverables)
        .set({ slots: pack.slots, dueAt: new Date(), modelFailures: 0 })
        .where(eq(deliverables.id, pack.id));
      await publishProgress(tx, pack);
    }
    return { microUsd, ...quote };
  });
}

// A requote covers only the unspent, authorized work. Paid siblings keep their result and lineage.
export async function resumeRemaining(scope: Scope, token?: string) {
  requireEnabled();
  return db.transaction(async (tx) => {
    const pack = await lockPack(tx, scope);
    if (token && pack.quote.remaining?.quoteToken === token) return pack.quote.remaining;
    if (
      pack.slots.some((s) => s.state === "running") ||
      !pack.slots.some((s) => s.state === "paused")
    )
      reject("No paused work to reapprove", "CONFLICT", 409);
    await verifyBindings(pack.userId, pack.snapshot, pack.bindings, pack.projectId, tx);
    const remaining = pack.slots.filter((s) => s.state === "pending" || s.state === "paused");
    const breakdown = [];
    for (const slot of remaining) {
      const { request } = describeSlot(
        pack.snapshot,
        pack.bindings,
        pack.direction,
        slot,
        quotePredecessors(slot),
      );
      breakdown.push({ slotKey: slot.key, microUsd: await getMicroUsdToReserve(request) });
    }
    const total = breakdown.reduce((sum, s) => sum + s.microUsd, 0);
    const signature = quoteSignature(
      {
        scope,
        version: pack.snapshot.version,
        breakdown,
        current: remaining.map((s) => [s.key, s.state, s.attempt]),
      },
      token,
    );
    const quote = { ...signature, breakdown, total };
    if (token) {
      for (const [index, slot] of remaining.entries()) {
        slot.microUsd = breakdown[index]!.microUsd;
        if (slot.state === "paused") {
          slot.attempt++;
          slot.failureReason = null;
          slot.state = "pending";
          delete slot.approvedLineage;
        }
      }
      await tx
        .update(deliverables)
        .set({
          quote: { ...pack.quote, remaining: quote },
          slots: pack.slots,
          modelFailures: 0,
          dueAt: new Date(),
        })
        .where(eq(deliverables.id, pack.id));
      await publishProgress(tx, pack);
    }
    return quote;
  });
}
