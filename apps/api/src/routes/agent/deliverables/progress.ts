import type { DeliverableStatus } from "@repo/shared";

export const progressMarker = "[Deliverable inventory]";

export function describeProgress(status: DeliverableStatus) {
  return {
    title: status.title,
    deliverableId: status.deliverableId,
    slots: status.slots.map(({ slotKey, name, state, artifact, dependsOn }) => ({
      slotKey,
      name: name.en,
      state,
      dependsOn,
      filename: artifact?.filename ?? null,
    })),
  };
}
export type PackProgress = ReturnType<typeof describeProgress>;

export function progressMessage(pack: PackProgress) {
  const files = pack.slots.filter((slot) => slot.filename).length;
  return [
    `${pack.title} — ${files} of ${pack.slots.length} files available.`,
    ...pack.slots.map((slot) => {
      const file = slot.filename ? ` (${slot.filename})` : "";
      return `- ${slot.name} [${slot.slotKey}]: ${slot.state}${file}`;
    }),
  ].join("\n");
}

export function progressInstructions(ledger: PackProgress[]) {
  return [
    "Deliverable ledger (server-owned). Use this over canvas placeholders, prior chat and task summaries.",
    `For questions about actual pack progress, completion, files, alignment or fidelity, return <message>${progressMarker}</message>. The server supplies the inventory. Do not narrate slot states yourself. For other questions answer normally. Describe design goals as goals. Never guarantee logo fidelity, placement or alignment from a plan, task or even the existence of a file.`,
    JSON.stringify(ledger),
  ].join("\n");
}

export function isInventoryReply(text: string) {
  return text.trim() === progressMarker || text.trim() === `<message>${progressMarker}</message>`;
}

export function renderInventory(ledger: PackProgress[]) {
  return ledger.length
    ? ledger.map(progressMessage).join("\n\n")
    : "No deliverable files have been submitted.";
}

export function needsInventoryCorrection(
  text: string,
  ledger: PackProgress[] | undefined,
  inventoryRequested = false,
) {
  if (!ledger || !text.trim()) return false;
  const prose = text.replace(/<\/?message>/gi, "").trim();
  if (isInventoryReply(text)) return false;
  if (inventoryRequested || prose.includes(progressMarker)) return true;
  // A design requirement or a question is not evidence that a result meets it.
  const resultClaim =
    /\b(?:is|are|was|were|has|have|still|already|now|finished|successfully|all|both)\b[^.!?\n]{0,100}\b(?:generating|generated|running|blocked|pending|queued|paused|failed|finished|completed|ready|done|aligned|available|downloadable|line[d]? up)\b|\b(?:poster|banner|story|box|card|slot|pack|logo|files?)s?\b[^.!?\n]{0,65}\b(?:failed|finished|succeeded|matches|lines? up)\b|(?:生成中|正在生成|已生成|仍在生成|已排队|已阻塞|受阻|失败了|已完成|已就绪|已对齐|对齐了)/iu;
  const fidelityClaim =
    /\b(?:guarantee[ds]?|pixel[- ]perfect|identical|unchanged|exactly (?:as|like)|preserved (?:exactly|perfectly)|will (?:match|preserve|retain|remain))\b|(?:完全一致|保证|原样保留|不会变形|一模一样)/iu;
  return resultClaim.test(prose) || fidelityClaim.test(prose);
}

export function asksForInventory(message: string) {
  return /\b(?:inventory|status|progress|still generating|which (?:files|slots|outputs).*(?:ready|available)|are .*(?:ready|aligned|done)|is .* (?:ready|done))\b|(?:进度|状态|生成好了吗|哪些.*(?:完成|下载)|都对齐了吗)/iu.test(
    message,
  );
}
