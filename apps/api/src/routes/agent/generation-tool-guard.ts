import type { AgentContextInput, BrandContext } from "@repo/shared";

const GENERATION_TOOL_NAMES = new Set(["generate_image", "generate_video", "create_character"]);
const YEAR_LIKE_MARKER = /(?<!\d)(?:1\d{3}|20\d{2}|21\d{2})(?!\d)/g;
const TECHNICAL_NUMBER =
  /\b\d+\s*(?:px\s*)?[x×]\s*\d+(?:\s*(?:pixels?\b|px\b|像素))?|\bISO\s*\d+\b|\b\d+\s*(?:dpi|ppi|pixels?|px|mm|fps|kelvin|K)\b/gi;
// A bare four-digit hashtag can be a printed year. Short color notation requires a color label.
const HEX_COLOR =
  /#[0-9a-f]{6}(?:[0-9a-f]{2})?(?![\w-])|(?:\b(?:colou?r|background(?:-colou?r)?|fill|stroke|palette|hex)|色值|色号|颜色)\s*[:=：]?\s*#[0-9a-f]{4}(?![\w-])/gi;
// Specific commercial facts can stand alone in a brief. Ambiguous clocks and origins
// need a lettering cue so scene lighting, video timestamps and materials stay usable.
const MONTH =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const DAY =
  "(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)";
const CLOCK = "(?:(?:[01]?\\d|2[0-3]):[0-5]\\d(?:[ \\t]*[ap]m)?|(?:1[0-2]|0?[1-9])[ \\t]*[ap]m)";
const RANGE = "[ \\t]*(?:[-–—~至到]|to)[ \\t]*";
const CLOCK_RANGE = new RegExp(
  `(?<![\\d:])(?:(?:daily|每日|每天)[ \\t]*)?${CLOCK}${RANGE}${CLOCK}(?![\\d:])`,
  "gi",
);
const SINGLE_CLOCK = new RegExp(`(?<![\\d:])${CLOCK}(?![\\d:])`, "gi");
const AMOUNT = "(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?";
const PRICE = new RegExp(
  `(?:[$¥€£]|\\b(?:RMB|CNY|USD|EUR|GBP))[ \\t]*${AMOUNT}|(?<![\\d.])${AMOUNT}[ \\t]*(?:元|美元|欧元|英镑)`,
  "gi",
);
const EXACT_PRICE = new RegExp(`^(?:${PRICE.source})$`, "i");
const DATE_DAY = "\\d{1,2}(?:st|nd|rd|th)?";
const ENGLISH_DATE = new RegExp(
  `\\b(?:${MONTH} +${DATE_DAY}(?:${RANGE}${DATE_DAY})?|${DATE_DAY} +${MONTH})(?:,? +(?:19|20)\\d{2})?\\b`,
  "gi",
);
const NUMERIC_DATE = /(?:\d{4}年)?\d{1,2}月\d{1,2}[日号]|\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/g;
const MONTH_NUMBERS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
const COPY_FACTS = [
  PRICE,
  CLOCK_RANGE,
  new RegExp(`\\b${DAY}${RANGE}${DAY}\\b`, "gi"),
  /(?:周|星期|礼拜)[一二三四五六日天]\s*[-–—至到~]\s*(?:周|星期|礼拜)?[一二三四五六日天]/g,
  ENGLISH_DATE,
  NUMERIC_DATE,
  /\b\d+(?:\.\d+)?\s*%\s*(?:off\b(?![- ]white\b)|discount\b)|\b(?:free shipping|buy one[ ,]+get one(?: free)?|limited[- ]time offer|BOGO)\b|买一送一|(?:全场)?(?<!\d)\d{1,2}(?:\.\d+)?折|限时特惠|立减\s*\d+(?:\.\d+)?/gi,
  /(?:https?:\/\/|\bwww\.)[\w.-]+(?:\/[\w./?=&%-]*)?|(?<![\w.+-])[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|(?<![\w@])@[\w]+(?:\.[\w]+)*|(?<![\w.-])(?:[a-z\d-]{1,63}\.){1,8}(?:com|net|org|shop|store|co|io)\b(?:\/[\w./?=&%-]*)?/gi,
  /(?<!\d)(?:(?:\+?1[-. ]?)?\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}|(?:\+86[- ]?)?1[3-9]\d{9})(?!\d)/g,
  /\b(?:No\.[ \t]*)?\d+[ \t]+(?:[a-z][a-z'.-]*[ \t]+){1,5}(?:St(?:reet)?|Ave(?:nue)?|Rd|Road|Blvd|Boulevard|Ln|Lane|Dr|Drive)\b/gi,
  /[\p{Script=Han}]{1,16}(?:路|街|巷|大道)\s*\d+号/gu,
  /\b(?:est\.?|since|founded(?: in)?|established(?: in)?)\s+\d{4}\b|(?:始于|创立于|成立于)\s*\d{4}年?/gi,
];
const WEEKDAY_WORD = new RegExp(`\\b${DAY}\\b`, "gi");

const NAKED_PHONE = /(?<!\d)\d{10}(?!\d)/g;
const CONTACT_NUMBER =
  /(?:\b(?:tel(?:ephone)?|phone|call|mobile)\b|电话|手机)\s*[:.]?\s*(\+?\d[\d ()-]{5,19}\d)/gi;
const ORIGIN =
  /\b(?:[Mm]ade|[Cc]rafted|[Gg]rown|[Rr]oasted|[Bb]aked|[Pp]roduced) in [A-Z][\w'-]*(?: [A-Z][\w'-]*){0,2}|\b(?:MADE|CRAFTED|GROWN|ROASTED|BAKED|PRODUCED) IN [A-Z]+(?: [A-Z]+){0,2}/g;
const CHINESE_ORIGIN = /(?:原产地|产地)\s*[:：]\s*[\p{Script=Han}]{2,8}/gu;
const PROVENANCE_INSTRUCTION =
  /\b(?:engraved|printed|visible|small|historic|historical|founding|establishment)\b[^.\n,;]{0,24}?\b(?:date|year)\b|\b(?:date|year)\b[^.\n,;]{0,24}?\b(?:mark|number|text|label|engraving|stamp)\b|(?:刻|印|标|显示|小|历史|创立|成立)[^。，\n]{0,12}(?:日期|年份|年代数字)/gi;
const EXACT_PROVENANCE_INSTRUCTION = new RegExp(`^(?:${PROVENANCE_INSTRUCTION.source})$`, "i");
const LETTERING =
  /(?:\b(?:print(?:ed)?|text|copy|lettering|inscri(?:be|ption)|label|caption|headline|footer|subtitle|badge|stamp|reads?|opening hours|open|doors|starts? at|schedule)\b|印上|文案|文字|营业时间|开场)/i;
const EXCLUSION =
  /(?:\b(?:no|without|avoid|omit|exclude|remove|do not (?:print|add|include|show))\b|不要|不含|避免|省略|移除|去掉|删除)[ "'“‘「]*(?:(?:the |a )?(?:text|words?|price|copy|label|date|year|日期|年份)[ "'“‘「:]*)?$/i;
const IDENTITY_CONTINUITY_REQUEST =
  /(?:按.{0,12}(?:定义|说明|简报|规格)|基于|沿用|延续|保持|保留|同一|相同|当前|品牌(?:系统|气质|识别|定义)|\b(?:based on|according to|same|existing|current|preserve|retain|continue)\b.{0,40}\b(?:brief|spec|definition|identity|brand|design|reference)?)/i;
const IDENTITY_REPLACEMENT_REQUEST =
  /(?:更名|改名|重命名|换(?:一个|成)?品牌|不要.{0,16}(?:旧|当前|原).{0,8}品牌|(?:另一个)?新品牌|\b(?:rename|rebrand|new brand|different brand|replace the brand|change the brand name)\b)/i;
const HAN_TOKEN = /^\p{Script=Han}+$/u;

type GenerationToolCall = { toolName: string; args: unknown };

export type GenerationProvenanceViolation = "UNSUPPORTED_FACTUAL_MARKER";
export type GenerationIdentityContinuityViolation =
  | "MISSING_COMMITTED_IDENTITY"
  | "AMBIGUOUS_COMMITTED_IDENTITY";

export function detectGenerationProvenanceViolation(
  toolCalls: GenerationToolCall[] | undefined,
  trustedUserText: string,
): GenerationProvenanceViolation | null {
  return unsupportedGenerationCopy(toolCalls, trustedUserText).length
    ? "UNSUPPORTED_FACTUAL_MARKER"
    : null;
}

function factKey(value: string): string {
  if (/[@/]|\bwww\.|\.[a-z]{2,}(?:$|\/)/i.test(value) && !/^\d{4}\//.test(value)) return value;
  if (EXACT_PROVENANCE_INSTRUCTION.test(value)) return "unspecified date or year";
  if (EXACT_PRICE.test(value)) {
    const currency = value.match(/[a-z$¥€£元美欧英镑]+/i)?.[0].toUpperCase() ?? "";
    const currencies: Record<string, string> = {
      RMB: "CNY",
      "¥": "CNY",
      元: "CNY",
      $: "USD",
      美元: "USD",
      "€": "EUR",
      欧元: "EUR",
      "£": "GBP",
      英镑: "GBP",
    };
    const amount = value
      .replace(/[^\d.]/g, "")
      .replace(/(\.\d*?)0+$/, "$1")
      .replace(/\.$/, "");
    return `${currencies[currency] ?? currency} ${amount}`;
  }
  if (/^\+?[\d(][\d(). -]{6,}$/.test(value) && value.replace(/\D/g, "").length >= 10) {
    return value.replace(/\D/g, "");
  }
  const date = value.toLowerCase().replace(/(\d)(?:st|nd|rd|th)\b/g, "$1");
  const namedDate =
    /^(?:([a-z]+) (\d{1,2})|(\d{1,2}) ([a-z]+))(?:\s*(?:[-–—~]|to)\s*(\d{1,2}))?(?:,? (\d{4}))?$/.exec(
      date,
    );
  if (namedDate) {
    const month = MONTH_NUMBERS.indexOf((namedDate[1] ?? namedDate[4]).slice(0, 3)) + 1;
    if (month) {
      const year = namedDate[6] ? `${namedDate[6]}-` : "";
      const end = namedDate[5] ? `-${Number(namedDate[5])}` : "";
      return `${year}${month}-${Number(namedDate[2] ?? namedDate[3])}${end}`;
    }
  }
  return value
    .toLowerCase()
    .replace(
      /(\d{4})年(\d{1,2})月(\d{1,2})[日号]|\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/g,
      (_, y, m, d, iy, im, id) => `${y ?? iy}-${Number(m ?? im)}-${Number(d ?? id)}`,
    )
    .replace(
      /\b(\d{1,2})(?::(\d{2}))?\s*([ap])m\b/g,
      (_, hour, minute, half) =>
        `${(Number(hour) % 12) + (half === "p" ? 12 : 0)}:${minute ?? "00"}`,
    )
    .replace(WEEKDAY_WORD, (day) => day.slice(0, 3))
    .replace(/^(\d{1,2})月(\d{1,2})[日号]$/, (_, m, d) => `${Number(m)}-${Number(d)}`)
    .replace(/(?<=\d)(?:st|nd|rd|th)\b/g, "")
    .replace(/^(?:daily|每日|每天)\s*/, "daily ")
    .replace(/^(?:est\.?|since|founded(?: in)?|established(?: in)?) (?=\d{4}$)/, "est. ")
    .replace(/\b0(?=\d:)/g, "")
    .replace(/[-–—~至到]|\bto\b/g, "-")
    .replace(/\s+/g, " ")
    .replace(/ *- */g, "-")
    .trim();
}

function factualCopy(text: string, source = false): string[] {
  const prompt = text.normalize("NFKC").replace(TECHNICAL_NUMBER, " ").replace(HEX_COLOR, " ");
  const facts = new Set<string>();
  // A whole claim takes precedence over pieces of it (e.g. the year in a price,
  // the first time in a schedule, or the domain in a reference URL).
  const claimed = new Uint8Array(prompt.length);
  const dateStarts = new Set<number>();
  function collect(pattern: RegExp, needsLettering = false) {
    for (const match of prompt.matchAll(pattern)) {
      const end = match.index + match[0].length;
      if (claimed[match.index] || claimed[end - 1]) continue;
      claimed.fill(1, match.index, end);
      const before =
        prompt
          .slice(Math.max(0, match.index - 100), match.index)
          .split(/[;。；,，\n]|\.(?=\s)/)
          .at(-1) ?? "";
      const after = prompt.slice(end, end + 60);
      if (EXCLUSION.test(before)) continue;
      if (pattern === SINGLE_CLOCK || pattern === CLOCK_RANGE) {
        if (
          /\b(?:aspect ratio|ratio|timecode|timeline|shot|clip|timestamp|lighting)\s*[:=]?\s*$/i.test(
            before,
          ) ||
          /^\s*(?:aspect|ratio|format|canvas|portrait|landscape|golden[- ]hour|sun(?:light|set|rise)|light(?:ing)?\b)/i.test(
            after,
          )
        )
          continue;
      }
      if (
        /\b(?:reference|photo|image|asset|texture)(?: (?:at|from|url))?\s*[:=]?\s*$/i.test(
          before,
        ) &&
        /^https?:\/\//i.test(match[0])
      )
        continue;
      if (
        needsLettering &&
        !source &&
        !LETTERING.test(before) &&
        !(/["“‘「'][^"”’」'\n]{0,60}$/.test(before) && /^[^"“‘「'\n]{0,60}["”’」']/.test(after))
      )
        continue;
      if (
        pattern === YEAR_LIKE_MARKER &&
        /^s?[- ](?:inspired|style|aesthetic|film look|era)\b/i.test(after)
      )
        continue;
      if (pattern === ENGLISH_DATE || pattern === NUMERIC_DATE || pattern === YEAR_LIKE_MARKER) {
        dateStarts.add(match.index);
        if (source) {
          for (const year of match[0].matchAll(YEAR_LIKE_MARKER)) facts.add(year[0]);
        }
      }
      if (source && pattern === CLOCK_RANGE) {
        for (const clock of match[0].matchAll(SINGLE_CLOCK)) facts.add(clock[0]);
      }
      facts.add((match[1] ?? match[0]).replace(/[.]$/, ""));
    }
  }
  for (const pattern of COPY_FACTS) collect(pattern);
  collect(CONTACT_NUMBER);
  collect(NAKED_PHONE, true);
  collect(ORIGIN, true);
  collect(CHINESE_ORIGIN);
  collect(SINGLE_CLOCK, true);
  collect(YEAR_LIKE_MARKER);
  // An explicit value in the same clause is checked above. A request for an
  // unspecified date still needs its own source.
  for (const match of prompt.matchAll(PROVENANCE_INSTRUCTION)) {
    const before = prompt.slice(Math.max(0, match.index - 50), match.index);
    if (EXCLUSION.test(before)) continue;
    const end = match.index + match[0].length;
    const separator = prompt.slice(end, end + 20).match(/^[\s"'“‘:()=-]*(?:of\s+)?/i)?.[0] ?? "";
    const hasExplicitDate = dateStarts.has(end + separator.length);
    if (!hasExplicitDate) facts.add(match[0]);
  }
  return [...facts];
}

// Supply only copy facts to the shared history input: canvas prose and kit rules must
// never become user instructions to unrelated protocol guards.
export function committedGenerationFacts(
  brand: BrandContext | null,
  canvas?: Pick<AgentContextInput, "shapes">,
) {
  const sources = brand
    ? [
        brand.brandName,
        brand.positioning,
        brand.styleSummary,
        ...brand.keywords,
        ...brand.mustUse,
        ...brand.priorityRules,
        ...brand.voice.commonWords,
        brand.voice.headlineStyle,
        brand.voice.ctaStyle,
        brand.agentSummary.promptPrefix,
      ]
    : [];
  for (const { props } of canvas?.shapes ?? []) {
    for (const value of [props?.title, props?.text, props?.content, props?.committedIdentity]) {
      if (typeof value === "string") sources.push(value);
    }
  }
  return [...new Set(sources.flatMap((source) => factualCopy(source, true)))].join("\n");
}

export function unsupportedGenerationCopy(
  toolCalls: GenerationToolCall[] | undefined,
  trustedUserText: string,
): string[] {
  const issues: string[] = [];
  let authorized: Set<string> | undefined;
  const latestLine = trustedUserText.trimEnd().split("\n").at(-1) ?? "";
  const titleOnly =
    /(?:^|[.。;；]\s*)(?:title[- ]only|only (?:the )?title|只(?:印|写|保留|要)标题)/i.test(
      latestLine,
    );
  for (const [index, tool] of (toolCalls ?? []).entries()) {
    if (!GENERATION_TOOL_NAMES.has(tool.toolName) || !tool.args || typeof tool.args !== "object")
      continue;
    const args = tool.args as Record<string, unknown>;
    const prompt =
      tool.toolName === "create_character" ? (args.imagePrompt ?? args.prompt) : args.prompt;
    if (typeof prompt !== "string") continue;
    const facts = factualCopy(prompt);
    const missing: string[] = [];
    if (facts.length) {
      authorized ??= new Set(factualCopy(trustedUserText, true).map(factKey));
      for (const fact of facts) {
        if (!authorized.has(factKey(fact))) missing.push(fact);
      }
    }
    if (titleOnly) {
      for (const match of prompt.matchAll(
        /(?:\b(?:subtitle|tagline|footer|subheading)\b|副标题|页脚)\s*[:：=]\s*["“「]([^"”」\n]+)["”」]/gi,
      )) {
        if (!EXCLUSION.test(prompt.slice(0, match.index))) missing.push(match[1]);
      }
    }
    if (missing.length) issues.push(`${tool.toolName} #${index + 1}: ${JSON.stringify(missing)}`);
  }
  return issues;
}

export function extractCommittedIdentityAnchors(
  canvasContext?: Pick<AgentContextInput, "shapes">,
): string[][] {
  return extractCommittedIdentities(canvasContext).map((identity) => identity.tokens);
}

export function groundGenerationIdentityContinuity(
  toolName: string,
  input: Record<string, unknown>,
  trustedUserText: string,
  canvasContext?: Pick<AgentContextInput, "shapes">,
): Record<string, unknown> {
  if (toolName !== "generate_image") return input;
  const identity = resolveCommittedIdentity(canvasContext, trustedUserText);
  if (!identity) return input;
  const prompt = input.prompt;
  const artifactIntent = input.artifactIntent;
  if (typeof prompt !== "string") return input;
  return {
    ...input,
    prompt: containsIdentity(prompt, identity.tokens)
      ? prompt
      : `${prompt.trim()}\nUse the exact committed identity name "${identity.value}" verbatim.`,
    ...(typeof artifactIntent === "string"
      ? {
          artifactIntent: containsIdentity(artifactIntent, identity.tokens)
            ? artifactIntent
            : `${identity.value}: ${artifactIntent}`.slice(0, 160),
        }
      : {}),
  };
}

function extractCommittedIdentities(
  canvasContext?: Pick<AgentContextInput, "shapes">,
): Array<{ value: string; tokens: string[] }> {
  const anchors = new Map<string, { value: string; tokens: string[] }>();
  for (const shape of canvasContext?.shapes ?? []) {
    const value = shape.props?.committedIdentity;
    if (typeof value !== "string") continue;
    const tokens = identityTokens(value);
    if (tokens.length > 0) {
      anchors.set([...tokens].sort().join("\u0000"), { value: value.trim(), tokens });
    }
  }
  return [...anchors.values()];
}

function resolveCommittedIdentity(
  canvasContext: Pick<AgentContextInput, "shapes"> | undefined,
  trustedUserText: string,
) {
  if (
    !IDENTITY_CONTINUITY_REQUEST.test(trustedUserText) ||
    IDENTITY_REPLACEMENT_REQUEST.test(trustedUserText)
  ) {
    return null;
  }
  const identities = extractCommittedIdentities(canvasContext);
  const selected = identities.filter((identity) =>
    containsIdentity(trustedUserText, identity.tokens),
  );
  if (selected.length === 1) return selected[0];
  return identities.length === 1 ? identities[0] : null;
}

export function detectGenerationIdentityContinuityViolation(
  toolCalls: GenerationToolCall[] | undefined,
  trustedUserText: string,
  identityAnchors: string[][],
): GenerationIdentityContinuityViolation | null {
  if (
    identityAnchors.length === 0 ||
    !IDENTITY_CONTINUITY_REQUEST.test(trustedUserText) ||
    IDENTITY_REPLACEMENT_REQUEST.test(trustedUserText)
  ) {
    return null;
  }
  const userSelectedAnchors = identityAnchors.filter((anchor) =>
    containsIdentity(trustedUserText, anchor),
  );
  let identityAnchor: string[] | undefined;
  if (userSelectedAnchors.length === 1) {
    identityAnchor = userSelectedAnchors[0];
  } else if (identityAnchors.length === 1) {
    identityAnchor = identityAnchors[0];
  }
  if (!identityAnchor) return "AMBIGUOUS_COMMITTED_IDENTITY";

  const imageCall = toolCalls?.find((tool) => tool.toolName === "generate_image");
  if (!imageCall?.args || typeof imageCall.args !== "object") return null;
  const prompt = (imageCall.args as Record<string, unknown>).prompt;
  const artifactIntent = (imageCall.args as Record<string, unknown>).artifactIntent;
  return typeof prompt === "string" &&
    containsIdentity(prompt, identityAnchor) &&
    (artifactIntent === undefined ||
      (typeof artifactIntent === "string" && containsIdentity(artifactIntent, identityAnchor)))
    ? null
    : "MISSING_COMMITTED_IDENTITY";
}

export function buildGenerationIdentityContinuityCorrection(
  violation: GenerationIdentityContinuityViolation = "MISSING_COMMITTED_IDENTITY",
): string {
  return violation === "AMBIGUOUS_COMMITTED_IDENTITY"
    ? "[System correction: This request depends on a committed identity, but the current canvas contains multiple committed identities and the user did not select one by exact name. Ask one concise clarification and do not call a paid generation tool.]"
    : "[System correction: This paid image request depends on one application-owned committedIdentity, but the provider prompt or artifactIntent omitted or generalized it. Repeat the exact committedIdentity in the English prompt and, when supplied, artifactIntent; placeholders such as “the brand name” or “same identity” are not preservation. Then call the image tool again without changing the requested artifact.]";
}

export function buildGenerationProvenanceCorrection(issues: string[] = []): string {
  return `[System correction: Remove the unsupported printed copy${issues.length ? ` listed here: ${issues.join("; ")}` : " from the generation prompt"}. Preserve the authorized lettering, artwork and other calls. Retry the corrected generation request without inventing replacements.]`;
}

function normalizeIdentityText(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase("en-US");
}

function containsIdentity(value: string, anchor: string[]): boolean {
  const normalized = normalizeIdentityText(value);
  const tokens = new Set(identityTokens(normalized));
  return anchor.every((token) =>
    HAN_TOKEN.test(token) ? normalized.includes(token) : tokens.has(token),
  );
}

function identityTokens(value: string): string[] {
  const tokens =
    normalizeIdentityText(value).match(/[\p{Script=Han}]+|[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) ?? [];
  return [...new Set(tokens)];
}
