import {
  type AgentMessageSegment,
  type AgentQuestionPrompt,
  type AgentTaskSummary,
  LAYERIZE_USER_CREDIT_CAP,
  quoteFixedOperationCredits,
} from "@repo/shared";
import { usesChineseCopy } from "./response-language";
import type { EmitActionContext } from "./tool-execution";

export type DecompositionMode = "layers" | "grid";
type ModeInput = Pick<
  EmitActionContext,
  | "userMessage"
  | "responseLanguage"
  | "currentEditRequest"
  | "referenceCatalog"
  | "confirmedDecompositionMode"
  | "confirmedBriaChoice"
  | "taskSummaries"
>;
const layerObject = /(?:[图圖][层層]|可(?:编辑|編輯)[层層]|[独獨]立[层層]|\blayers?\b)/iu;
const gridObject =
  /(?:宫格|网格|格子|切片|分块|矩形块|多张图|\d\s*[x×]\s*\d|\b(?:grid|tiles?|rectangles?|slices?)\b)/iu;
const labelContext =
  /(?:标题|标语|文案|文件名|命名|名为|名字|叫做|叫作|字样|写着|写有|印着|上面写|写上|\b(?:title|headline|caption|labelled|labeled|filename|wording|slogan|reading|printed|with the words|called|named|says?)\b)/iu;
const withheld =
  /(?:不要|不能|不想|不用|禁止|无需|先别|还没|报价|收费|多少钱|费用|确认|是否|介绍|教程|解释|讲解|对比|区别|了解|取消|停手|暂停|别拆|什么意思|\b(?:not|never|without|avoid|cancel|stop|wait|compare|explain|describe|learn|difference|what does|instead of|how much|costs?|price|before|unless|confirm|ask me)\b|n['’]t\b)/iu;
const noSpend =
  /(?:免[费費]|[预預][览覽]|不(?:要|用|想|可)?(?:[付收][费費]|扣[费費]|扣(?:除)?[积積]分|花[钱錢])|\b(?:free|preview|no (?:payments?|billing|new tasks?|charges?|fees?|costs?|credits?|spending)|without (?:paying|payment|charging|spending)|do not (?:bill|charge)|don['’]t (?:bill|charge))\b)/iu;
const conditional = /(?:还是|或者|如果|\b(?:whether|either|or|if)\b)/iu;
function nonImperative(words: string) {
  return withheld.test(words) || conditional.test(words) || noSpend.test(words);
}
const actionStart =
  /^(?:(?:请|麻烦|帮我|我要|我想|希望|可以|能否|想要)\s*)*(?:(?:把|将|对).{0,65})?(?:拆|分离|分解|提取|切|裁|按.{0,10}(?:网格|宫格|行列)|图层拆分|(?:[九四十六]宫格|网格|矩形)(?:切图|切片|分块|裁切))|^(?:(?:please|can you|could you|i(?:'d like to| want to))\s+)*(?:split|separate|extract|decompose|isolate|break|cut|slice|divide|tile|grid (?:cut|split|slice))\b/iu;
const layerOutcome =
  /(?:拆(?:分)?图层|拆层|图层拆分|(?:拆成|拆为|拆分为|拆分成|分解成|分解为|提取成|提取为|拆出|分离出|提取|分离)[\p{Script=Han}]{0,14}(?:图层|可编辑层|独立层)|\b(?:into|as|to)\s+(?:(?:separate|individual|editable|semantic|transparent|distinct|multiple|their|own|its|the)\s+)*layers?\b|\b(?:extract|separate|isolate)\s+(?:(?:the|all|editable|individual|image|foreground|background|text)\s+)*layers?\b)/iu;
const gridOutcome =
  /(?:[九四十六]宫格|网格|宫格|格子|切片|矩形|[2-9]\s*[×x]\s*[2-9]|(?:切|分)(?:成|为)(?:[二三四五六七八九十\d]+|多)张|\b(?:grid|tiles?|rectangles?|equal (?:pieces|parts|images))\b)/iu;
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

function userWords(ctx: ModeInput) {
  let words = ctx.currentEditRequest ?? ctx.userMessage ?? "";
  for (const ref of (ctx.referenceCatalog ?? [])
    .filter((ref) => ref.currentTurn)
    .sort((a, b) => b.label.length - a.label.length))
    words = words.replaceAll(`@${ref.label}`, " ");
  // An unrecognized pointer may contain spaces or action-like words in its filename.
  return words.includes("@") ? "" : words;
}

function unquoted(words: string) {
  // Quoted names are data. Only an imperative with a stated output can authorize layer generation.
  return words
    .normalize("NFKC")
    .replace(/“[^”]*”|「[^」]*」|《[^》]*》|‘[^’]*’|'[^']*'|"[^"]*"|`[^`]*`/gu, " ");
}

const layerShortcut =
  /^(?:image\s+to\s+layers|(?:图片|图像|圖片|圖像)\s*(?:转|轉)(?:为|為|成)?\s*(?:图层|圖層))(?=$|[.!！。；;，,\s])/iu;
function writtenMode(commands: string): DecompositionMode | undefined {
  const command = commands.trim();
  if (layerShortcut.test(command) && /^[.!！。]*$/u.test(command.replace(layerShortcut, "")))
    return "layers";
  const modes = new Set<DecompositionMode>();
  if (labelContext.test(commands)) return;
  for (const part of commands.split(/[。.!！?？;；,，\n]/u)) {
    const clause = part.trim();
    if (!actionStart.test(clause) || nonImperative(clause)) continue;
    if (!nonImperative(commands) && layerOutcome.test(clause)) modes.add("layers");
    if (gridOutcome.test(clause)) modes.add("grid");
  }
  if (modes.size === 1) return modes.values().next().value;
}

function optionMode(label: string): DecompositionMode | undefined {
  const layers = layerObject.test(label);
  const grid = gridObject.test(label);
  if (layers === grid || nonImperative(label) || labelContext.test(label)) return;
  if (grid) return "grid";
  // A layered style, a preview, or a tutorial is not a request to execute the paid operation.
  if (
    /^(?:(?:拆(?:分)?|分解|分离|提取)(?:成|为|出)?)?(?:(?:可编辑|独立|透明)的?)?(?:图层|可编辑层)$|^(?:(?:split|separate|extract|decompose)(?: (?:it|the image))?(?: into)? )?(?:editable |individual |separate |the )*layers$/iu.test(
      label.trim(),
    )
  )
    return "layers";
}

export function standardDecompositionAnswer(question: AgentQuestionPrompt, answer: unknown) {
  if (question.kind !== "single" || typeof answer !== "string") return;
  const standard = Object.values(serverPrompts).some(
    (fixed) =>
      fixed.prompt === question.prompt &&
      fixed.options.length === question.options.length &&
      fixed.options.every((option, index) => option === question.options[index]),
  );
  if (standard && question.options.includes(answer)) return optionMode(answer);
}

export function answeredDecompositionMode(
  segments: AgentMessageSegment[] | undefined,
  runId: string,
  ctx: ModeInput,
): DecompositionMode | undefined {
  for (const segment of [...(segments ?? [])].reverse()) {
    if (segment.type !== "question") continue;
    const { question, status, answer, runId: sourceRun } = segment.question;
    if (
      sourceRun !== runId ||
      status !== "answered" ||
      question.kind !== "single" ||
      typeof answer !== "string" ||
      !question.options.includes(answer)
    )
      continue;
    // A model can copy the exact text of a server prompt. Require an actual request to act
    // even when the recorded options happen to match our two standard buttons.
    const request = unquoted(userWords(ctx));
    if (
      decompositionWithheld(ctx) ||
      !request.split(/[。.!！?？;；,，\n]/u).some((clause) => actionStart.test(clause.trim()))
    )
      continue;
    const fixed = standardDecompositionAnswer(question, answer);
    if (fixed) return fixed;
    if (conditional.test(request) || labelContext.test(request)) continue;
    if (
      !/^(?:你(?:想|希望|要)(?:我)?(?:怎么|如何|怎样)(?:来)?(?:拆分|拆|分割|切分)(?:这张图(?:片)?|图片|图|它)?|(?:这张图(?:片)?|图片)(?:要|想)?(?:怎么|如何)(?:拆分|拆|分割)|how (?:would you like (?:me to|to)|should I) (?:split|separate|slice|decompose) (?:the image|this image|it|the picture))[？?]?$/iu.test(
        question.prompt.trim(),
      )
    )
      continue;
    const options = question.options.map(optionMode);
    if (options.includes("layers") && options.includes("grid")) return optionMode(answer);
  }
}

export type BriaChoice = "apply" | "keep";
export type DecompositionProvider =
  | "seedream-5-pro"
  | "bria-ad-delayer"
  | "confirmation_required"
  | "declined"
  | "information";

const bria = /\bbria(?:[ -]ad[ -]delayer)?\b/iu;

// Only a complete question can be answered in place of the entire chat turn.
export function isBriaInformationQuestion(ctx: ModeInput): boolean {
  const message = (ctx.currentEditRequest ?? ctx.userMessage ?? "").normalize("NFKC").trim();
  if (!bria.test(message)) return false;
  const question = message
    .replace(bria, "Bria")
    .replace(/\s+/gu, " ")
    .replace(/[?!.。]+$/u, "")
    .replace(/[?.,!]\s*I(?: am|['’]m) (?:only|just) asking (?:for|about) the price$/iu, "")
    .trim();
  return [
    /^(?:how much is bria|how (?:much|many credits) does bria cost|what(?: is|['’]s) the (?:price|cost) of bria)(?: to extract editable text(?: layers?)?)?$/iu,
    /^(?:can bria extract editable text(?: layers?)?|does bria support editable text(?: layers?)?|can (?:you|I) use bria|do you support bria)$/iu,
    /^(?:[请請][问問]\s*)?bria\s*(?:多少[钱錢]|(?:需要|要)?多少[积積]分|怎[么麼]收[费費]|的?[价價]格是多少)$/iu,
    /^bria\s*(?:支持|支援|可以|能)(?:提取)?可(?:编辑|編輯)(?:文字|文本)(?:[图圖][层層])?[吗嗎]$/iu,
  ].some((pattern) => pattern.test(question));
}

const editableObjects =
  /(?:可(?:编辑|編輯)(?:的)?(?:文字|文本|字體|字体)|(?:文字|文本)(?:可以|可)(?:编辑|編輯)|\b(?:editable (?:font|type|text)|text\b.{0,28}\beditable)\b)/iu;
const editingWords =
  /(?:(?:編輯|编辑|修改)(?:拆出來的|拆出来的|拆分后的|拆分後的|图层里的|圖層裡的|里面的|裡面的|其中的)?(?:文字|文本)|\b(?:edit|change) (?:the |its |this |that |extracted |separated |layer )*(?:text|typeface)\b)/iu;
const layersContext =
  /(?:拆(?:图|圖|层|層|分|出)|分[层層]|[图圖][层層]|\b(?:layers?|split|separat\w*|decompos\w*|delayer|extract\w*)\b)/iu;
const suggestion =
  /(?:\bwhy (?:not|don['’]t (?:we|you)|didn['’]t you) (?:use|try|switch to)|(?:为什么|為什麼|怎么|怎麼|为啥|為啥)不(?:用|试试|試試|换成|換成|使用))/iu;
// Additional qualifiers used in provider-specific comparisons and capability questions.
const advisory =
  /(?:不用扣|先別|停手|停止|不必|不要再|比如|例如|听说|聽說|也许|也許|暫停|暂停|只(?:是)?(?:想)?(?:问|問|了解)|報價|价格|價[格錢]|差异|多少錢|費用|積分|區別|差異|\b(?:pricing|credits?|cheaper|just asking|do nothing|only asking|heard|maybe|perhaps|ignore|example)\b)/iu;
const capability =
  /(?:是否|能不能|支[持援].*[嗎吗]|[可行]以?[嗎吗]|[為为]什[麼么]|\b(?:what|when|why|how (?:does|much|can I)|do you support|can (?:I|it|bria)|is (?:there|it|bria))\b)/iu;
const useBria =
  /^(?:(?:please|can you|could you|i want (?:you )?to)\s+)*(?:(?:use|try|run|apply|switch to|redo (?:it|this) with)\s+bria)\b|^(?:(?:请|請|帮我|幫我|麻烦|麻煩|改为|改為)\s*)*(?:使用|用|换成|換成|改用|切换到|切換到)\s*bria\b/iu;
const wantsText =
  /^(?:(?:please|can you|could you|i want to|i need to)\s+)*(?:make|extract|split|separate|decompose|convert|keep)\b|^(?:i (?:want|need) (?:to edit|editable|the text))\b|^(?:请|請|帮我|幫我|让我|讓我|我要|我想|把|将|將|提取|拆|分[层層]|保留|让|讓)/iu;

function latestCompletedOrQueuedSplit(ctx: ModeInput): AgentTaskSummary | undefined {
  const latest = ctx.taskSummaries?.[0];
  if (
    latest?.type === "image_decompose" &&
    ["queued", "running", "succeeded"].includes(latest.status)
  )
    return latest;
}

export function requestsDecompositionRedo(ctx: ModeInput): boolean {
  if (ctx.confirmedBriaChoice === "apply") return true;
  const words = unquoted(userWords(ctx));
  if (!bria.test(words) && !layersContext.test(words)) return false;
  return /(?:重(?:新)?拆|重新(?:分层|分層|拆分)|(?:改用|換成|换成|切换到|切換到)\s*bria|(?:用|使用).{0,30}(?:重做|重拆)|\b(?:redo|rerun|retry|re-run|re-split)\s+(?:it|this|that|the (?:previous|last|split|decomposition))\b|\b(?:switch to bria|use bria(?: ad delayer)? instead|(?:split|separate|decompose)\b.{0,35}\bagain)\b)/iu.test(
    words,
  );
}
export function previousDecompositionForRedo(ctx: ModeInput): AgentTaskSummary | undefined {
  if (!requestsDecompositionRedo(ctx)) return;
  const explicitPastSplit =
    /(?:上(?:一)?次.{0,12}(?:拆层|拆層|分层|分層|拆分)|\b(?:previous|last|earlier) (?:layer separation|split|decomposition)\b)/iu.test(
      unquoted(userWords(ctx)),
    );
  if (!explicitPastSplit || ctx.confirmedBriaChoice === "apply")
    return latestCompletedOrQueuedSplit(ctx);
  const split = ctx.taskSummaries?.find((task) => task.type === "image_decompose");
  if (split && ["queued", "running", "succeeded"].includes(split.status)) return split;
}

export function resolveDecompositionProvider(ctx: ModeInput): DecompositionProvider {
  const words = unquoted(userWords(ctx))
    .trim()
    .replace(/^(?:yes|好的|好|是的)[,，、]\s*/iu, "");
  if (ctx.confirmedBriaChoice === "keep") return "declined";
  if (isBriaInformationQuestion(ctx)) return "information";
  const previous = latestCompletedOrQueuedSplit(ctx);
  const mentionsBria =
    bria.test(words) &&
    (layersContext.test(words) ||
      editableObjects.test(words) ||
      editingWords.test(words) ||
      /(?:报价|報價|多少钱|多少錢|[费費]用|价格|價格|积分|積分|\b(?:costs?|pricing|prices?|credits?)\b)/iu.test(
        words,
      ) ||
      suggestion.test(words) ||
      requestsDecompositionRedo(ctx) ||
      previous ||
      /^(?:(?:please )?(?:use|run|try|apply)|(?:请|請)?(?:用|使用))\s*bria[.!！。]?$/iu.test(
        words,
      ));
  // Editing words inside an image is an ordinary image edit. Bria is selected for
  // editable text objects, or for a request explicitly tied to extracting layers.
  const requestsText =
    editableObjects.test(words) || (editingWords.test(words) && layersContext.test(words));
  const fileAsSource =
    /\bbria(?:[ -]ad[ -]delayer)?\.(?:png|jpe?g|webp|gif|avif|svg|pdf|heic)\b/iu.test(words);
  if (
    (!mentionsBria && !requestsText) ||
    fileAsSource ||
    /(?:\bas (?:a|the|my|an?) (?:source|reference|subject|example) (?:for|of) (?:a|my|the|this) new\b|(?:作为|作為).{0,12}(?:新海报|新海報|新图|新圖).{0,12}(?:参考|參考))/iu.test(
      words,
    ) ||
    labelContext.test(words) ||
    /^(?:(?:please )?(?:generate|design|create|draw)\b|(?:请|請)?(?:设计|設計|生成|绘制|繪製|创作|創作))/iu.test(
      words,
    )
  )
    return "seedream-5-pro";
  const suggested = suggestion.test(words);
  const conditions = suggested
    ? words
        .replace(suggestion, "")
        .replace(/\binstead of (?:using )?(?:the default|seedream)\b/giu, "")
    : words;
  if (nonImperative(conditions) || advisory.test(conditions) || gridOutcome.test(words))
    return "information";
  if (suggested) {
    if (previous && previous.model !== "bria-ad-delayer") {
      return ctx.confirmedBriaChoice === "apply" ? "bria-ad-delayer" : "confirmation_required";
    }
    return "information";
  }
  if (capability.test(words) || /^can you (?:access|use) bria(?: ad delayer)?[?!.]?$/iu.test(words))
    return "information";
  const namedOperation = words.replace(bria, "");
  const splitDeliverable =
    layerObject.test(namedOperation) ||
    /(?:拆[图圖片層层]|分[层層]|\b(?:split|decompose|separate) (?:this|that|the|my|an?) (?:image|photo|poster|picture)\b)/iu.test(
      namedOperation,
    );
  const directMethod =
    useBria.test(words) &&
    (splitDeliverable ||
      requestsText ||
      requestsDecompositionRedo(ctx) ||
      /^.{0,34}\bbria(?:[ -]ad[ -]delayer)?[.!。！]?$/iu.test(words) ||
      /\bbria(?:[ -]ad[ -]delayer)?\s+(?:on|for) (?:this|that|the) (?:image|photo|poster)[.!]?$/iu.test(
        words,
      ));
  const selectedBria =
    directMethod ||
    ((actionStart.test(words) || requestsDecompositionRedo(ctx)) &&
      (splitDeliverable || requestsText) &&
      /(?:\b(?:using|with|via|through) (?:the )?bria\b|(?:使用|改用|用|换成|換成)\s*bria\b)/iu.test(
        words,
      ));
  if (
    (mentionsBria && selectedBria) ||
    (requestsText && (wantsText.test(words) || actionStart.test(words)))
  )
    return "bria-ad-delayer";
  return "information";
}

function briaPrice() {
  return quoteFixedOperationCredits("image-bria-delayer").finalCredits;
}
export function briaDecompositionQuestion(
  ctx: ModeInput,
): Extract<AgentQuestionPrompt, { kind: "single" }> {
  return isChinese(ctx)
    ? {
        kind: "single",
        prompt: `支持 Bria AD Delayer。要用它重新拆分并提取可编辑文字吗？这会新建一个 ${briaPrice()} 积分的任务。`,
        options: ["用 Bria 拆成可编辑文字图层", "保留当前结果"],
      }
    : {
        kind: "single",
        prompt: `Bria AD Delayer can extract editable text. Run it again as a new task for ${briaPrice()} credits?`,
        options: ["Use Bria to extract editable text layers", "Keep the current result"],
      };
}

export function normalizeBriaConfirmation(
  ctx: ModeInput,
  question: AgentQuestionPrompt,
): AgentQuestionPrompt {
  if (question.kind !== "single" || resolveDecompositionProvider(ctx) !== "confirmation_required")
    return question;
  const proposed = [question.prompt, ...question.options].join(" ");
  return bria.test(proposed) &&
    /(?:换用|換用|改用|使用|重拆|重新|\b(?:switch|use|run|rerun|retry|redo)\b)/iu.test(proposed)
    ? briaDecompositionQuestion(ctx)
    : question;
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
  const latest = ctx.taskSummaries?.[0];
  const ordinaryGeneration =
    suggestion.test(unquoted(userWords(ctx))) &&
    latest?.type === "image_generate" &&
    latest.source === "agent" &&
    latest.status === "succeeded" &&
    (latest.resultCount ?? 0) > 0;
  let previous = "";
  if (ordinaryGeneration)
    previous = isChinese(ctx)
      ? "最近一次 Agent 任务生成了普通图片，没有提取可编辑文字。"
      : "The latest Agent task generated an ordinary image without extracting editable text. ";
  return isChinese(ctx)
    ? `${previous}Berryon 支持 Bria AD Delayer，它可以把识别到的文字提取为可编辑文本。每次运行需 ${briaPrice()} 积分。默认的 Seedream 拆层按实际图层数结算，最多 ${LAYERIZE_USER_CREDIT_CAP} 积分。`
    : `${previous}Berryon supports Bria AD Delayer, which can extract recognized text as editable text layers. It costs ${briaPrice()} credits per run. Default Seedream layer separation is billed by the resulting layer count, up to ${LAYERIZE_USER_CREDIT_CAP} credits.`;
}

export function shouldRouteDecompositionRequest(ctx: ModeInput) {
  const commands = unquoted(userWords(ctx));
  if (
    noSpend.test(commands) &&
    !labelContext.test(commands) &&
    layersContext.test(commands) &&
    (actionStart.test(commands.trim()) || layerShortcut.test(commands.trim()))
  )
    return true;
  const provider = resolveDecompositionProvider(ctx);
  if (provider === "information")
    return isBriaInformationQuestion(ctx) || Boolean(writtenMode(commands));
  return provider !== "seedream-5-pro" || Boolean(writtenMode(commands));
}

export function resolveDecompositionMode(ctx: ModeInput): DecompositionMode | undefined {
  const commands = unquoted(userWords(ctx));
  const written = writtenMode(commands);
  if (
    written === "grid" ||
    ctx.confirmedDecompositionMode === "grid" ||
    (bria.test(commands) && gridOutcome.test(commands) && !labelContext.test(commands))
  )
    return "grid";
  const provider = resolveDecompositionProvider(ctx);
  if (provider === "bria-ad-delayer") return "layers";
  if (provider !== "seedream-5-pro" || decompositionWithheld(ctx)) return;
  return ctx.confirmedDecompositionMode ?? written;
}

export function decompositionWithheld(ctx: ModeInput) {
  return (
    resolveDecompositionProvider(ctx) !== "bria-ad-delayer" &&
    (withheld.test(userWords(ctx) || ctx.currentEditRequest || ctx.userMessage || "") ||
      noSpend.test(userWords(ctx) || ctx.currentEditRequest || ctx.userMessage || ""))
  );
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

export function decompositionExplanation(ctx: ModeInput) {
  const intro = isChinese(ctx)
    ? "拆层会将画面元素分离成可编辑图层。"
    : "Layer separation extracts editable elements from the image. ";
  return intro + gridSplitDirections(ctx);
}
