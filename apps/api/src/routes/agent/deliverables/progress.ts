import type { DeliverableStatus } from "@repo/shared";

import { type CopyLanguageHint, chineseCopyFor } from "../response-language";

const compositionMarker = "[Deliverable composition]";
export const progressMarker = "[Deliverable inventory]";

export function describeProgress(status: DeliverableStatus) {
  return {
    title: status.title,
    deliverableId: status.deliverableId,
    slots: status.slots.map(({ slotKey, name, state, artifact, dependsOn, composition }) => ({
      slotKey,
      name: name.en,
      ...(name["zh-CN"] && { chineseName: name["zh-CN"] }),
      state,
      dependsOn,
      ...(composition && { composition }),
      filename: artifact?.filename ?? null,
    })),
  };
}
export type PackProgress = ReturnType<typeof describeProgress>;

const SLOT_STATES_ZH: Record<PackProgress["slots"][number]["state"], string> = {
  pending: "待处理",
  running: "进行中",
  ready: "已就绪",
  failed: "失败",
  blocked: "受阻",
  paused: "已暂停",
};

export function progressMessage(pack: PackProgress, language?: CopyLanguageHint) {
  const zh = chineseCopyFor(language);
  const files = pack.slots.filter((slot) => slot.filename).length;
  return [
    zh
      ? `${pack.title}：共 ${pack.slots.length} 个文件，${files} 个可用。`
      : `${pack.title}: ${files} of ${pack.slots.length} files available.`,
    ...pack.slots.map((slot) => {
      const file = slot.filename ? ` (${slot.filename})` : "";
      const fact =
        slot.filename && slot.composition === "campaign-source-and-type"
          ? zh
            ? "；原图已等比适配，标题和日期单独排版。"
            : "; original artwork fitted proportionally, title and date typeset separately."
          : "";
      const state = zh ? SLOT_STATES_ZH[slot.state] : slot.state;
      return `- ${zh && slot.chineseName ? slot.chineseName : slot.name} [${slot.slotKey}]${zh ? "：" : ": "}${state}${file}${fact}`;
    }),
  ].join("\n");
}

export function progressInstructions(ledger: PackProgress[]) {
  return [
    "Deliverable ledger (server-owned). Use this over canvas placeholders, prior chat and task summaries.",
    `For questions about actual pack progress, completion, files, alignment or fidelity, return <message>${progressMarker}</message>. The server supplies the inventory and recorded composition details. For questions about how existing artwork or lettering was made or preserved, return <message>${compositionMarker}</message>. Do not narrate slot states yourself. For other questions answer normally. Describe design goals as goals. Never guarantee logo fidelity, placement or alignment from a plan, task or even the existence of a file.`,
    JSON.stringify(ledger),
  ].join("\n");
}

export function isInventoryReply(text: string) {
  return [progressMarker, compositionMarker].some(
    (marker) => text.trim() === marker || text.trim() === `<message>${marker}</message>`,
  );
}

export function renderInventory(
  ledger: PackProgress[],
  reply = progressMarker,
  language?: CopyLanguageHint,
) {
  const zh = chineseCopyFor(language);
  if (reply.includes(compositionMarker)) {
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
  if (ledger.length) return ledger.map((pack) => progressMessage(pack, language)).join("\n\n");
  return zh ? "尚未提交任何交付文件。" : "No deliverable files have been submitted.";
}

export function needsInventoryCorrection(text: string, ledger: PackProgress[] | undefined) {
  return Boolean(
    ledger &&
      !isInventoryReply(text) &&
      [progressMarker, compositionMarker].some((marker) => text.includes(marker)),
  );
}
