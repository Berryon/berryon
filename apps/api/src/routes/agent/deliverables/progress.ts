import type { DeliverableStatus } from "@repo/shared";

export const progressMarker = "[Deliverable inventory]";

export function describeProgress(status: DeliverableStatus) {
  return {
    title: status.title,
    deliverableId: status.deliverableId,
    slots: status.slots.map(({ slotKey, name, state, artifact, dependsOn, composition }) => ({
      slotKey,
      name: name.en,
      state,
      dependsOn,
      ...(composition && { composition }),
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
      const fact =
        slot.filename && slot.composition === "campaign-source-and-type"
          ? " — original artwork fitted proportionally, title and date typeset separately."
          : "";
      return `- ${slot.name} [${slot.slotKey}]: ${slot.state}${file}${fact}`;
    }),
  ].join("\n");
}

export function progressInstructions(ledger: PackProgress[]) {
  return [
    "Deliverable ledger (server-owned). Use this over canvas placeholders, prior chat and task summaries.",
    `For questions about actual pack progress, completion, files, alignment or fidelity, return <message>${progressMarker}</message>. The server supplies the inventory and recorded composition details. Also use this marker for questions about how existing artwork or lettering was made or preserved. Do not narrate slot states yourself. For other questions answer normally. Describe design goals as goals. Never guarantee logo fidelity, placement or alignment from a plan, task or even the existence of a file.`,
    JSON.stringify(ledger),
  ].join("\n");
}

export function isInventoryReply(text: string) {
  return text.trim() === progressMarker || text.trim() === `<message>${progressMarker}</message>`;
}

function asksAboutSource(message: string) {
  return /\b(?:how|was|were|did|has|have|is|are)\b.{0,100}\b(?:preserv\w*|redraw\w*|redrew|repaint\w*|typeset|composit\w*)|(?:原始素材|原图|原画|主视觉|文字).{0,60}(?:如何|怎么|怎样|是否|有无|有没有|是不是).{0,25}(?:保留|处理|重绘|重画|排版|合成|生成)|(?:原图|主视觉|文字).{0,30}(?:重绘|重画|保留|合成)(?:了)?(?:吗|么)/iu.test(
    message,
  );
}

export function renderInventory(ledger: PackProgress[], message = "") {
  if (asksAboutSource(message)) {
    const zh = /\p{Script=Han}/u.test(message);
    const files = ledger.flatMap((pack) =>
      pack.slots
        .filter((slot) => slot.filename && slot.composition === "campaign-source-and-type")
        .map((slot) => slot.filename),
    );
    if (files.length)
      return zh
        ? `${files.join("、")} 的合成记录显示，渲染器把完整原图等比缩放后放在底图上，并单独排入确认的标题和日期。`
        : `For ${files.join(", ")}, the renderer fitted the complete original artwork proportionally onto the backplate and typeset the approved title and date separately.`;
    return zh
      ? "当前交付记录里没有可核实的素材合成说明。"
      : "The current delivery records do not establish how the source was composed.";
  }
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
  return (
    resultClaim.test(prose) ||
    fidelityClaim.test(prose) ||
    /\b(?:redrawn|repainted|redrew|recreated|typeset by the model)\b|(?:重绘|重画|模型.{0,12}(?:画的|画出|绘制))/iu.test(
      prose,
    )
  );
}

export function asksForInventory(message: string) {
  return (
    asksAboutSource(message) ||
    /\b(?:inventory|status|progress|still generating|which (?:files|slots|outputs).*(?:ready|available)|are .*(?:ready|aligned|done)|is .* (?:ready|done))\b|(?:进度|状态|生成好了吗|哪些.*(?:完成|下载)|都对齐了吗)/iu.test(
      message,
    )
  );
}
