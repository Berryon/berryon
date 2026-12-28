/**
 * Resolve the user's conversation language and place its directive next to the current request.
 * The shared output reviewer checks the language of the conversational reply.
 */

import { type AgentMessageSegment, replaceFlowNodeTokens } from "@repo/shared";

export type ResponseLanguageSource = "explicit" | "current" | "history" | "ui" | "default";

export interface AgentResponseLanguage {
  /** BCP 47 tag such as "en" or "zh"; "und-Latn" when only the script is known. */
  tag: string;
  /** English display name used in model directives, or null when only the script is known. */
  name: string | null;
  source: ResponseLanguageSource;
}

type Script = "han" | "kana" | "hangul" | "cyrillic" | "arabic" | "thai" | "hebrew" | "latin";

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  zh: "Chinese",
  ja: "Japanese",
  ko: "Korean",
  es: "Spanish",
  fr: "French",
  de: "German",
  pt: "Portuguese",
  it: "Italian",
  nl: "Dutch",
  ru: "Russian",
  ar: "Arabic",
  th: "Thai",
  he: "Hebrew",
};

const SCRIPT_LANGUAGES: Partial<Record<Script, string>> = {
  han: "zh",
  kana: "ja",
  hangul: "ko",
  arabic: "ar",
  thai: "th",
  hebrew: "he",
};

const SCRIPT_PATTERNS: Array<[Script, RegExp]> = [
  ["kana", /[\p{Script=Hiragana}\p{Script=Katakana}]/gu],
  ["han", /\p{Script=Han}/gu],
  ["hangul", /\p{Script=Hangul}/gu],
  ["cyrillic", /\p{Script=Cyrillic}/gu],
  ["arabic", /\p{Script=Arabic}/gu],
  ["thai", /\p{Script=Thai}/gu],
  ["hebrew", /\p{Script=Hebrew}/gu],
  ["latin", /\p{Script=Latin}/gu],
];

// Short, high-frequency function words. Enough to tell common Latin-script languages apart in
// chat-length messages; anything ambiguous falls back to "same language as the user".
const LATIN_STOPWORDS: Record<string, ReadonlySet<string>> = {
  en: new Set(
    "the a an and of to in on is are it this that for with my me you your i we can please make want add what how do not be from at as more like".split(
      " ",
    ),
  ),
  es: new Set(
    "el la los las del que y en un una por para con es quiero hazme haz mi por favor más como pero muy".split(
      " ",
    ),
  ),
  fr: new Set(
    "le la les des du et un une est pour avec je veux dans sur fais mon ma mes pas plus comme".split(
      " ",
    ),
  ),
  de: new Set(
    "der die das und ein eine ist mit für ich nicht bitte mach auf zu im den dem mehr wie".split(
      " ",
    ),
  ),
  pt: new Set(
    "o os um uma do da dos das que e para com eu quero não faça em mais como muito".split(" "),
  ),
  it: new Set("il lo gli un una di che per con voglio fai nel della è non più come".split(" ")),
  nl: new Set("de het een en van ik wil met voor is maak niet op ook meer".split(" ")),
};

const LATIN_DIACRITIC_HINTS: Array<[string, RegExp]> = [
  ["es", /[ñ¿¡]/giu],
  ["fr", /[œçêîôûèë]/giu],
  ["de", /[ßäöü]/giu],
  ["pt", /[ãõç]/giu],
  ["it", /[àèìòù]/giu],
];

const NAMED_LANGUAGES: Array<[string, RegExp]> = [
  ["en", /^(?:english|英文|英语|英語)$/i],
  ["zh", /^(?:chinese|mandarin|中文|汉语|漢語|普通话|普通話|简体中文|繁体中文|繁體中文)$/i],
  ["ja", /^(?:japanese|日文|日语|日語)$/i],
  ["ko", /^(?:korean|韩文|韩语|韓語|韓文)$/i],
  ["es", /^(?:spanish|español|西班牙语)$/i],
  ["fr", /^(?:french|français|法语|法文)$/i],
  ["de", /^(?:german|deutsch|德语|德文)$/i],
  ["pt", /^(?:portuguese|português|葡萄牙语)$/i],
  ["it", /^(?:italian|italiano|意大利语)$/i],
  ["nl", /^(?:dutch|nederlands)$/i],
  ["ru", /^(?:russian|русский|俄语)$/i],
];

const EN_LANGUAGE_WORDS =
  "english|chinese|mandarin|japanese|korean|spanish|español|french|français|german|deutsch|portuguese|português|italian|italiano|dutch|nederlands|russian";
const ZH_LANGUAGE_WORDS =
  "中文|汉语|漢語|普通话|普通話|简体中文|繁体中文|繁體中文|英文|英语|英語|日文|日语|日語|韩文|韩语|韓語|韓文|西班牙语|法语|法文|德语|德文|葡萄牙语|意大利语|俄语";
const EXPLICIT_REQUEST_PATTERNS = [
  new RegExp(
    `(?:^|[.!?,;，。！？\\n])\\s*(?:(?:please|from now on|can you|could you|always|now)\\s+)*(?:reply|respond|answer|chat|communicate|continue|speak)\\s+(?:(?:to me|with me|only|back|please)\\s+)*in\\s+(${EN_LANGUAGE_WORDS})\\b`,
    "iu",
  ),
  new RegExp(
    `\\b(?:switch|change)\\s+(?:our|your|the)\\s+(?:replies|response language|chat|conversation)\\s+to\\s+(${EN_LANGUAGE_WORDS})\\b`,
    "iu",
  ),
  new RegExp(
    `^\\s*(?:please\\s+)?(?:in\\s+)?(${EN_LANGUAGE_WORDS})(?:\\s+please)?\\s*[.!]?\\s*$`,
    "iu",
  ),
  new RegExp(
    `(?:^|[，。！？,.;!\\n])(?:之后|接下来|接下來|今后|以後|以后|从现在起|從現在起|请|請|你|能否|可以|麻烦|麻煩|都|一直|只|还|還|还是|還是|继续|繼續|跟我|和我|给我|給我|[ \t])*(?:用|使用|改用|换成|換成|切换(?:到|成)?|切換(?:到|成)?)\\s*(${ZH_LANGUAGE_WORDS})\\s*(?:来|來)?\\s*(?:和我|跟我|与我|與我|给我|給我)?\\s*(?:回答|回复|回覆|交流|对话|對話|聊天?|说话|說話|说|說|沟通|溝通)`,
    "u",
  ),
  new RegExp(
    `(?:^|[，。！？,.;!\\n])\\s*(?:请|請|你|能|可以|麻烦|麻煩)*\\s*(?:说|說|讲|講)\\s*(${ZH_LANGUAGE_WORDS})`,
    "u",
  ),
];

const NATIVE_REPLY_REQUESTS: [string, RegExp][] = [
  ["ja", /日本語で(?:返信|返事|回答|答えて|話して|お願いします)/u],
  ["ko", /한국어로\s*(?:답|대답|응답|말해|부탁)/u],
  ["es", /\b(?:responde|respóndeme|contesta) en español\b/iu],
  ["fr", /\b(?:réponds|répondez)(?:-moi)? en français\b/iu],
  ["de", /\b(?:antworte|antworten Sie)(?: mir)?(?: bitte)? auf Deutsch\b/iu],
  ["pt", /\b(?:responda|responde) em português\b/iu],
  ["it", /\b(?:rispondi|rispondimi) in italiano\b/iu],
  ["nl", /\b(?:antwoord|reageer)(?: graag)? in het Nederlands\b/iu],
  ["ru", /(?:ответь|отвечай|отвечайте|ответьте) (?:по-русски|на русском)/iu],
  ["ar", /(?:أجب|رد|أرجو الرد) (?:باللغة العربية|بالعربية)/u],
  ["th", /ตอบ(?:กลับ)?เป็นภาษาไทย/u],
  ["he", /(?:ענה|תענה|השב|תעני) בעברית/u],
];

const QUOTED_SPANS =
  /"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|「[^」\n]*」|『[^』\n]*』|《[^》\n]*》|`[^`\n]*`/g;
const URLS = /\bhttps?:\/\/\S+|\bwww\.\S+/gi;

function stripNonInstructionText(text: string): string {
  return text.replace(URLS, " ").replace(QUOTED_SPANS, " ");
}

function countScripts(text: string): Record<Script, number> {
  const counts = {} as Record<Script, number>;
  for (const [script, pattern] of SCRIPT_PATTERNS)
    counts[script] = text.match(pattern)?.length ?? 0;
  return counts;
}

function language(tag: string, source: ResponseLanguageSource): AgentResponseLanguage {
  return { tag, name: LANGUAGE_NAMES[tag] ?? null, source };
}

function detectLatinLanguage(text: string): string | null {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const scores = new Map<string, number>();
  for (const [tag, stopwords] of Object.entries(LATIN_STOPWORDS)) {
    scores.set(tag, words.filter((word) => stopwords.has(word)).length);
  }
  for (const [tag, pattern] of LATIN_DIACRITIC_HINTS) {
    scores.set(tag, (scores.get(tag) ?? 0) + 2 * (text.match(pattern)?.length ?? 0));
  }
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const [best, second] = ranked;
  if (!best || best[1] === 0 || (second && second[1] === best[1])) return null;
  return best[0];
}

/**
 * Detect the language a short user message is written in. Returns null when the text carries no
 * usable language signal (empty, digits only, emoji, a bare @mention).
 */
export function detectTextLanguage(
  text: string,
  source: ResponseLanguageSource = "current",
): AgentResponseLanguage | null {
  const instructionText = stripNonInstructionText(text);
  const counts = countScripts(instructionText);
  // Kana is decisive for Japanese even when Han dominates.
  if (counts.kana > 0) return language("ja", source);
  // One Han character carries roughly a word; compare against Latin words, not letters.
  const latinWords = instructionText.match(/\p{Script=Latin}+/gu)?.length ?? 0;
  const weights: Array<[Script, number]> = [
    ["han", counts.han / 2],
    ["hangul", counts.hangul / 2],
    ["cyrillic", counts.cyrillic / 5],
    ["arabic", counts.arabic / 5],
    ["thai", counts.thai / 5],
    ["hebrew", counts.hebrew / 5],
    ["latin", latinWords],
  ];
  const [dominant, weight] = weights.sort((a, b) => b[1] - a[1])[0]!;
  if (weight <= 0) return null;
  if (dominant === "latin") {
    const latin = detectLatinLanguage(instructionText);
    return latin ? language(latin, source) : { tag: "und-Latn", name: null, source };
  }
  if (dominant === "cyrillic") return language("ru", source);
  return language(SCRIPT_LANGUAGES[dominant] ?? "en", source);
}

/** Find an explicit "reply in X" / "用X回答" request. */
export function detectExplicitLanguageRequest(text: string): AgentResponseLanguage | null {
  const instructions = stripNonInstructionText(text);
  for (const [tag, pattern] of NATIVE_REPLY_REQUESTS)
    if (pattern.test(instructions)) return language(tag, "explicit");
  for (const pattern of EXPLICIT_REQUEST_PATTERNS) {
    const named = pattern.exec(instructions)?.[1];
    if (!named) continue;
    const tag = NAMED_LANGUAGES.find(([, matcher]) => matcher.test(named.trim()))?.[0];
    if (tag) return language(tag, "explicit");
  }
  return null;
}

/** Map a UI locale such as "zh-CN" or "en-US" to a response language. */
export function languageFromLocale(locale: string | undefined): AgentResponseLanguage | null {
  const primary = locale?.trim().toLowerCase().split(/[-_]/)[0];
  if (!primary || !/^[a-z]{2,3}$/.test(primary)) return null;
  return language(primary, "ui");
}

const SHORT_REPLY_WORDS = 3;

function isLatinScript(lang: AgentResponseLanguage | null) {
  return Boolean(lang && (lang.tag === "und-Latn" || LATIN_STOPWORDS[lang.tag]));
}

/**
 * Use the latest explicit language request, then current text, prior user text, UI locale
 * and English. Short ambiguous Latin replies follow history or UI. Longer ones prefer a
 * Latin-script language from history or UI and otherwise ask the model to mirror the user.
 */
export function resolveAgentResponseLanguage(input: {
  currentText: string;
  priorUserTexts?: readonly string[];
  uiLocale?: string;
  previous?: AgentResponseLanguage;
}): AgentResponseLanguage {
  const prior = [...(input.priorUserTexts ?? [])].reverse();
  for (const text of [input.currentText, ...prior]) {
    const explicit = detectExplicitLanguageRequest(text);
    if (explicit) return explicit;
  }
  if (input.previous?.source === "explicit") return input.previous;
  const current = detectTextLanguage(input.currentText, "current");
  const history =
    prior.map((text) => detectTextLanguage(text, "history")).find((lang) => lang?.name) ??
    input.previous ??
    null;
  const ui = languageFromLocale(input.uiLocale);
  if (current) {
    const latinWords =
      stripNonInstructionText(input.currentText).match(/\p{Script=Latin}+/gu)?.length ?? 0;
    if (history?.name && isLatinScript(current) && latinWords <= SHORT_REPLY_WORDS) return history;
    if (
      history?.tag === "ja" &&
      current.tag === "zh" &&
      /^[\p{Script=Han}\s\p{P}\d]{1,8}$/u.test(input.currentText)
    )
      return history;
    if (current.name) return current;
    if (latinWords <= SHORT_REPLY_WORDS) return history ?? ui ?? current;
    if (history?.name) return history;
    if (isLatinScript(ui)) return ui!;
    return current;
  }
  return history ?? ui ?? language("en", "default");
}

/** Language for a message the user adds while a run is in progress. */
export function continueResponseLanguage(
  previous: AgentResponseLanguage | undefined,
  text: string,
): AgentResponseLanguage | undefined {
  if (!previous && !detectTextLanguage(text) && !detectExplicitLanguageRequest(text))
    return undefined;
  return resolveAgentResponseLanguage({ currentText: text, previous });
}

/** The per-turn directive placed right after the current user request. */
export function formatResponseLanguageDirective(lang: AgentResponseLanguage): string {
  if (!lang.name) {
    return "[Response language: the language of the current user request, which is written in Latin script. Do not answer in Chinese. Write every <message>, ask_user question, and option in that language.]";
  }
  const name =
    lang.tag === "zh" ? "Chinese (match the user's Simplified or Traditional script)" : lang.name;
  return `[Response language: ${name}. Write every <message>, ask_user question, and option in ${lang.name}. Earlier assistant replies, tool results, canvas or Brand Kit text, and English generation prompts do not change this.]`;
}

/** Whether fixed server copy (fallback and error messages) should be written in Chinese. */
export function usesChineseCopy(input: {
  responseLanguage?: AgentResponseLanguage;
  text?: string;
}): boolean {
  const lang = input.responseLanguage ?? detectTextLanguage(input.text ?? "");
  return lang?.tag === "zh";
}

/** A resolved response language, or raw user text when none was resolved (older stored runs). */
export type CopyLanguageHint = AgentResponseLanguage | string | undefined;

export function chineseCopyFor(hint: CopyLanguageHint): boolean {
  return typeof hint === "object"
    ? usesChineseCopy({ responseLanguage: hint })
    : usesChineseCopy({ text: hint });
}

export function buildResponseLanguageCorrection(lang: AgentResponseLanguage): string {
  const target = lang.name ?? "the language of the current user request";
  return `[System correction: Your <message> used the wrong conversational language. The response language for this conversation is ${target}. Write the same reply in ${target}, keeping the same decisions and tool calls.]`;
}

export function likelyLanguageMismatch(reply: string, target: AgentResponseLanguage | undefined) {
  if (!target?.name) return false;
  const prose = stripNonInstructionText(
    reply.replace(/<\/?message>|\x60\x60\x60[\s\S]*?\x60\x60\x60/gu, " "),
  );
  if ((prose.match(/\p{L}/gu)?.length ?? 0) < 12) return false;
  const detected = detectTextLanguage(prose);
  return Boolean(
    detected?.name &&
      detected.tag !== target.tag &&
      !(target.tag === "ja" && detected.tag === "zh"),
  );
}

export function languageInput(content: AgentMessageSegment[]): string {
  return content
    .flatMap((segment) => {
      if (segment.type === "text" && !segment.inspiration)
        return [replaceFlowNodeTokens(segment.content, () => " ")];
      if (segment.type === "pins")
        return segment.items.flatMap((pin) => (pin.note ? [pin.note] : []));
      return [];
    })
    .join("\n");
}

const BARE_LATIN_LANGUAGE = /^\s*(?:please\s+)?(?:in\s+)?\p{L}+(?:\s+please)?\s*[.!]?\s*$/iu;

export function languageRequestedInAnswer(answer: unknown): AgentResponseLanguage | null {
  if (typeof answer !== "string") return null;
  if (/\p{Script=Latin}/u.test(answer) && BARE_LATIN_LANGUAGE.test(answer)) return null;
  return detectExplicitLanguageRequest(answer);
}

export function languageHistory(
  messages: readonly { role: string; userId: string; content: AgentMessageSegment[] }[],
  userId: string,
) {
  return messages.flatMap<AgentMessageSegment[]>((m) => {
    if (m.userId !== userId) return [];
    if (m.role === "user") return [m.content];
    if (m.role !== "assistant") return [];
    return m.content.flatMap((segment) => {
      if (
        segment.type !== "question" ||
        segment.question.status !== "answered" ||
        segment.question.question.kind !== "text"
      )
        return [];
      const answer = segment.question.answer;
      return typeof answer === "string" && languageRequestedInAnswer(answer)
        ? [[{ type: "text" as const, content: answer }]]
        : [];
    });
  });
}

export function conversationLanguage(
  current: AgentMessageSegment[],
  history: AgentMessageSegment[][],
  uiLocale?: string,
): AgentResponseLanguage {
  const currentText = languageInput(current.filter((s) => s.type !== "pins"));
  const recent: string[] = [];
  for (let i = history.length - 1; i >= 0; i--) {
    const first = history[i][0];
    if (first && "conversationLanguage" in first && first.conversationLanguage) {
      const { tag, explicit } = first.conversationLanguage;
      let previous = language(tag, explicit ? "explicit" : "history");
      for (const text of recent.reverse())
        previous = continueResponseLanguage(previous, text) ?? previous;
      return resolveAgentResponseLanguage({
        currentText,
        previous,
        uiLocale,
      });
    }
    const text = languageInput(history[i].filter((s) => s.type !== "pins"));
    if (text.trim()) recent.push(text);
  }
  if (!currentText.trim() && !recent.length) {
    const note = languageInput(current);
    if (!detectExplicitLanguageRequest(note))
      return resolveAgentResponseLanguage({ currentText: note, uiLocale });
  }
  return resolveAgentResponseLanguage({
    currentText,
    priorUserTexts: recent.reverse(),
    uiLocale,
  });
}

export function withConversationLanguage(
  content: AgentMessageSegment[],
  resolved: AgentResponseLanguage,
): AgentMessageSegment[] {
  const [first, ...rest] = content;
  if (
    !first ||
    (first.type !== "text" &&
      first.type !== "skill" &&
      first.type !== "pins" &&
      first.type !== "references")
  )
    return content;
  return [
    {
      ...first,
      conversationLanguage: { tag: resolved.tag, explicit: resolved.source === "explicit" },
    },
    ...rest,
  ];
}
