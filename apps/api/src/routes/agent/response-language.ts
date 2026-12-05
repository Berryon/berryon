/**
 * Response-language policy for the Agent.
 *
 * The model is told which language to answer in on every turn instead of being left to infer it
 * from a rule at the top of a long system prompt. DeepSeek drifts into Chinese when the only
 * signal is that rule, so the server resolves the language deterministically and injects it next
 * to the current request, and the protocol guard rejects replies that come back in Chinese when
 * the conversation is not.
 */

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
    `\\b(?:reply|respond|answer|speak|talk|chat|communicate|continue)\\b[^.!?\\n]{0,40}?\\bin\\s+(${EN_LANGUAGE_WORDS})\\b`,
    "iu",
  ),
  new RegExp(`\\b(?:switch|change)\\s+(?:back\\s+)?to\\s+(${EN_LANGUAGE_WORDS})\\b`, "iu"),
  new RegExp(
    `^\\s*(?:please\\s+)?(?:in\\s+)?(${EN_LANGUAGE_WORDS})(?:\\s+please)?\\s*[.!]?\\s*$`,
    "iu",
  ),
  new RegExp(
    `(?:用|使用|改用|换成|換成|切换(?:到|成)?|切換(?:到|成)?)\\s*(${ZH_LANGUAGE_WORDS})\\s*(?:来|來)?\\s*(?:和我|跟我|与我|與我|给我|給我)?\\s*(?:回答|回复|回覆|交流|对话|對話|聊天?|说话|說話|说|說|沟通|溝通)`,
    "u",
  ),
  new RegExp(`(?:^|请|請|你|能|可以|麻烦|麻煩)\\s*(?:说|說|讲|講)\\s*(${ZH_LANGUAGE_WORDS})`, "u"),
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
  for (const pattern of EXPLICIT_REQUEST_PATTERNS) {
    const named = pattern.exec(text)?.[1];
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
 * Resolve the response language for one turn.
 *
 * Order: the most recent explicit request (current message first, then earlier user messages),
 * the current message, the most recent earlier user message with text, the UI locale, English.
 * When the current message is Latin script but its exact language is unclear, a very short reply
 * ("ok", "v2") follows history or the UI; a longer one prefers a Latin-script language from history
 * or the UI and otherwise tells the model to mirror the user.
 */
export function resolveAgentResponseLanguage(input: {
  currentText: string;
  priorUserTexts?: readonly string[];
  uiLocale?: string;
}): AgentResponseLanguage {
  const prior = [...(input.priorUserTexts ?? [])].reverse();
  for (const text of [input.currentText, ...prior]) {
    const explicit = detectExplicitLanguageRequest(text);
    if (explicit) return explicit;
  }
  const current = detectTextLanguage(input.currentText, "current");
  if (current?.name) return current;
  const history =
    prior.map((text) => detectTextLanguage(text, "history")).find((lang) => lang?.name) ?? null;
  const ui = languageFromLocale(input.uiLocale);
  if (current) {
    const latinWords = input.currentText.match(/\p{Script=Latin}+/gu)?.length ?? 0;
    if (latinWords <= SHORT_REPLY_WORDS) return history ?? ui ?? current;
    if (isLatinScript(history)) return history!;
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
  const explicit = detectExplicitLanguageRequest(text);
  if (explicit) return explicit;
  if (previous?.source === "explicit") return previous;
  const latinWords = text.match(/\p{Script=Latin}+/gu)?.length ?? 0;
  const detected = detectTextLanguage(text);
  if (!detected || (!detected.name && latinWords <= SHORT_REPLY_WORDS)) return previous;
  return detected;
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

const CJK_IN_REPLY = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu;

/**
 * A reply came back mostly in Chinese/Japanese characters although the response language uses
 * neither. Quoted spans are ignored so echoing user-supplied copy (e.g. a Chinese slogan) passes.
 */
export function detectResponseLanguageMismatch(
  text: string,
  lang: AgentResponseLanguage | undefined,
): boolean {
  if (!lang || lang.tag === "zh" || lang.tag === "ja") return false;
  const visible = stripNonInstructionText(text.replace(/<\/?message>/g, " "));
  const cjk = visible.match(CJK_IN_REPLY)?.length ?? 0;
  if (cjk < 6) return false;
  const otherWords =
    visible.match(/[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Hangul}\p{Script=Arabic}]+/gu)
      ?.length ?? 0;
  return cjk / 2 > otherWords;
}

export function buildResponseLanguageCorrection(lang: AgentResponseLanguage): string {
  const target = lang.name ?? "the language of the current user request";
  return `[System correction: Your <message> was written in Chinese, but the response language for this conversation is ${target}. Write the same reply in ${target}, keeping the same decisions and tool calls.]`;
}
