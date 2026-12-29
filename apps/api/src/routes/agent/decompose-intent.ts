import {
  type AgentQuestionPrompt,
  formatCostUsd,
  quoteFixedOperationMicroUsd,
  quoteNanoBanana3DecomposeMicroUsd,
} from "@repo/shared";
import { isDesktopCloud } from "../../lib/desktop-cloud-session";
import { isSelfHostMode } from "../../lib/self-host-mode";
import { usesChineseCopy } from "./response-language";
import type { EmitActionContext } from "./tool-execution";

export type DecompositionMode = "layers" | "grid";
type ModeInput = Pick<
  EmitActionContext,
  | "userMessage"
  | "responseLanguage"
  | "currentEditRequest"
  | "confirmedDecompositionMode"
  | "confirmedBriaChoice"
>;
const serverPrompts = {
  zh: {
    kind: "single",
    prompt: "你想怎么拆分这张图？",
    options: ["拆成可编辑图层", "按网格切成多张图"],
  },
  en: {
    kind: "single",
    prompt: "How would you like to split the image?",
    options: ["Separate into editable layers", "Cut into a grid of images"],
  },
} satisfies Record<string, Extract<AgentQuestionPrompt, { kind: "single" }>>;

export function standardDecompositionAnswer(question: AgentQuestionPrompt, answer: unknown) {
  if (question.kind !== "single" || typeof answer !== "string") return;
  const standard = Object.values(serverPrompts).some(
    (fixed) =>
      fixed.prompt === question.prompt &&
      fixed.options.length === question.options.length &&
      fixed.options.every((option, index) => option === question.options[index]),
  );
  if (standard && question.options.includes(answer))
    return answer === question.options[0] ? "layers" : "grid";
}

export type BriaChoice = "apply" | "keep";
/** Only a native confirmation or an explicit tool outcome can select a paid operation. */
export function decompositionOutcome(ctx: ModeInput, input: Record<string, unknown>) {
  if (ctx.confirmedBriaChoice === "keep") return "declined";
  if (ctx.confirmedDecompositionMode === "grid" || input.mode === "grid") return "grid";
  if (input.mode === "information") return "information";
  if (ctx.confirmedBriaChoice === "apply") return "bria-ad-delayer";
  if (
    input.mode === "confirm_editable_text" ||
    (input.mode === "editable_text" &&
      (input.sourceTaskId || ctx.confirmedDecompositionMode === "layers"))
  )
    return "confirmation_required";
  if (input.mode === "editable_text") return "bria-ad-delayer";
  if (ctx.confirmedDecompositionMode === "layers" || input.mode === "layers")
    return "nano-banana-3";
  return "mode_required";
}

function briaPrice() {
  return formatCostUsd(quoteFixedOperationMicroUsd("image-bria-delayer").microUsd);
}

function layerPrice() {
  return formatCostUsd(quoteNanoBanana3DecomposeMicroUsd({ layerCount: 1 }).microUsd);
}
export function briaDecompositionQuestion(
  ctx: ModeInput,
): Extract<AgentQuestionPrompt, { kind: "single" }> {
  return isChinese(ctx)
    ? {
        kind: "single",
        prompt:
          isSelfHostMode() && !isDesktopCloud()
            ? "要使用 Bria AD Delayer 重新拆分并提取可编辑文字吗？这将使用你的供应商密钥新建一次任务。"
            : `支持 Bria AD Delayer。要用它重新拆分并提取可编辑文字吗？这会新建一个 ${briaPrice()} 的任务。`,
        options: ["用 Bria 拆成可编辑文字图层", "保留当前结果"],
      }
    : {
        kind: "single",
        prompt:
          isSelfHostMode() && !isDesktopCloud()
            ? "Run Bria AD Delayer again with your provider key to extract editable text?"
            : `Bria AD Delayer can extract editable text. Run it again as a new task for ${briaPrice()}?`,
        options: ["Use Bria to extract editable text layers", "Keep the current result"],
      };
}

export function briaQuestionAnswer(
  ctx: ModeInput,
  question: AgentQuestionPrompt,
  answer: unknown,
): BriaChoice | undefined {
  if (question.kind !== "single" || typeof answer !== "string") return;
  const fixed = briaDecompositionQuestion(ctx);
  if (
    question.prompt !== fixed.prompt ||
    question.options.length !== 2 ||
    !fixed.options.every((option, index) => question.options[index] === option)
  )
    return;
  if (answer === fixed.options[0]) return "apply";
  if (answer === fixed.options[1]) return "keep";
}

export function briaDecompositionInformation(ctx: ModeInput) {
  if (ctx.confirmedBriaChoice === "keep")
    return isChinese(ctx) ? "已保留当前结果。" : "Your current result has been kept.";
  if (isSelfHostMode() && !isDesktopCloud())
    return isChinese(ctx)
      ? "Bria AD Delayer 可以提取可编辑文字。普通拆层使用 Nano Banana 3。费用请查看供应商账单。"
      : "Bria AD Delayer extracts editable text. Nano Banana 3 separates ordinary layers. Check your provider dashboard for charges.";
  return isChinese(ctx)
    ? `Berryon 支持 Bria AD Delayer，它可以把识别到的文字提取为可编辑文本。每次运行 ${briaPrice()}。默认的 Nano Banana 3 拆层按实际图层数结算，每层 ${layerPrice()}。`
    : `Berryon supports Bria AD Delayer, which can extract recognized text as editable text layers. It costs ${briaPrice()} per run. Default Nano Banana 3 layer separation is billed by the resulting layer count at ${layerPrice()} per layer.`;
}

function isChinese(ctx: ModeInput) {
  return usesChineseCopy({
    responseLanguage: ctx.responseLanguage,
    text: ctx.currentEditRequest ?? ctx.userMessage,
  });
}
export function decompositionModeQuestion(ctx: ModeInput) {
  return serverPrompts[isChinese(ctx) ? "zh" : "en"];
}
export function gridSplitDirections(ctx: ModeInput) {
  return isChinese(ctx)
    ? "在 Node Flow 中选中图片节点，打开「更多图片工具」，在「快速拆分」中选择网格大小。"
    : "In Node Flow, select the image node, open More image tools, and choose a grid size under Quick split.";
}
