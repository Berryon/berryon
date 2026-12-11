export type MidjourneyVersion = "7" | "8.1" | "8.2";

export interface NormalizeApimartMidjourneyPromptInput {
  prompt: string;
  version: MidjourneyVersion;
  negativePrompt?: string;
  hasReferenceImages?: boolean;
  stylize?: number;
}

export interface NormalizedApimartMidjourneyPrompt {
  prompt: string;
  negativePrompt?: string;
  rawFromPrompt: boolean;
}

interface ParsedMidjourneyState {
  rawFromPrompt: boolean;
  stylize?: number;
  chaos?: number;
  weird?: number;
  exp?: number;
  stop?: number;
  seed?: number;
  tile: boolean;
  profileCodes: string[];
  sref: string[];
  sw?: number;
  sv?: number;
  oref: string[];
  ow?: number;
  noTerms: string[];
}

const KNOWN_MIDJOURNEY_FLAGS = new Set([
  "ar",
  "aspect",
  "v",
  "version",
  "niji",
  "raw",
  "style",
  "hd",
  "iw",
  "fast",
  "relax",
  "turbo",
  "draft",
  "q",
  "quality",
  "r",
  "repeat",
  "stealth",
  "public",
  "video",
  "uplight",
  "upbeta",
  "upanime",
  "test",
  "testp",
  "creative",
  "cref",
  "cw",
  "oref",
  "ow",
  "sref",
  "sw",
  "sv",
  "s",
  "stylize",
  "c",
  "chaos",
  "w",
  "weird",
  "seed",
  "sameseed",
  "stop",
  "exp",
  "tile",
  "p",
  "profile",
  "no",
]);

const ATTACHED_NUMERIC_FLAG_PATTERN =
  /(^|\s)--(ar|aspect|v|version|niji|s|stylize|iw|c|chaos|w|weird|q|quality|r|repeat|seed|sameseed|stop|sw|cw|ow|sv|exp)(\d[\d.:]*)(?=\s|$|[,.;:!?])/gi;

const SMART_DASH_FLAG_PATTERN =
  /(^|\s)[\u2013\u2014\u2015\u2212\uFF0D]{1,2}([a-z][a-z0-9-]*)(\d[\d.:]*)?(?=\s|$|[,.;:!?])/gi;

const TRAILING_PUNCTUATION_PATTERN = /[,.;:!?]+$/;
const PROFILE_CODE_WEIGHTED_PATTERN = /^[a-z0-9_-]{5,32}::-?\d+(?:\.\d+)?$/i;
const PROFILE_CODE_WITH_DIGIT_PATTERN = /^(?=.*\d)[a-z0-9_-]{5,32}$/i;
const PROFILE_CODE_ALPHA_END_PATTERN = /^[a-z0-9]{6,12}$/i;
const NUMERIC_STYLE_CODE_PATTERN = /^\d+(?:::-?\d+(?:\.\d+)?)?$/;
const VERSION_NUMBER_PATTERN = /^\d+(?:\.\d+)?$/;

export function midjourneyVersionFromModel(model: string | undefined): MidjourneyVersion {
  if (model === "midjourney-v7") return "7";
  if (model === "midjourney-v8.1") return "8.1";
  return "8.2";
}

function stripTrailingPunctuation(token: string): string {
  return token.replace(TRAILING_PUNCTUATION_PATTERN, "");
}

function normalizeControlChars(value: string): string {
  let result = "";
  for (const ch of value.replace(/\r\n?/g, "\n")) {
    const code = ch.charCodeAt(0);
    if (ch === "\n") {
      result += "\n";
    } else if (ch === "\t") {
      result += " ";
    } else if (code >= 0x20 && code !== 0x7f) {
      result += ch;
    }
  }
  return result;
}

function stripDiscordCommandPrefix(value: string): string {
  let current = value;
  while (/^\s*\/imagine(?=\s|:|$)/i.test(current)) {
    const stripped = current.replace(/^\s*\/imagine(?:\s+prompt\s*:|\s*:|\s+)?/i, "");
    if (stripped === current) break;
    current = stripped;
  }
  return current;
}

function normalizeMalformedDoubleColons(value: string): string {
  return (
    value
      .replace(/:{3,}/g, "::")
      .replace(/(^|\n)\s*--::(?:-?\d+(?:\.\d+)?)?(?=\s|$|[,.;:!?])/g, "$1")
      .replace(/(\S)\s*--::(-?\d+(?:\.\d+)?)?/g, (_match, prev: string, weight?: string) =>
        weight ? `${prev}::${weight}` : `${prev}::`,
      )
      // Joining `--::` onto a word that ends in a colon (`prompt: --::`) can form `:::` again.
      .replace(/:{3,}/g, "::")
  );
}

function normalizeSmartDashFlags(value: string): string {
  const withAsciiDashes = value.replace(
    SMART_DASH_FLAG_PATTERN,
    (full, prefix: string, flag: string, attached?: string) => {
      const lower = flag.toLowerCase();
      if (KNOWN_MIDJOURNEY_FLAGS.has(lower)) {
        return attached ? `${prefix}--${lower} ${attached}` : `${prefix}--${lower}`;
      }
      const splitAttached =
        /^(ar|aspect|v|version|niji|s|stylize|iw|c|chaos|w|weird|q|quality|r|repeat|seed|sameseed|stop|sw|cw|ow|sv|exp)(\d[\d.:]*)$/i.exec(
          flag,
        );
      if (splitAttached) {
        return `${prefix}--${splitAttached[1]!.toLowerCase()} ${splitAttached[2]!}${attached ?? ""}`;
      }
      return full;
    },
  );
  return withAsciiDashes.replace(
    ATTACHED_NUMERIC_FLAG_PATTERN,
    (_full, prefix: string, flag: string, val: string) => `${prefix}--${flag.toLowerCase()} ${val}`,
  );
}

function parseBoundedNumber(
  raw: string | undefined,
  min: number,
  max: number,
  integer: boolean,
): number | undefined {
  if (!raw) return undefined;
  const cleaned = stripTrailingPunctuation(raw);
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return undefined;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return undefined;
  const clamped = Math.min(max, Math.max(min, parsed));
  return integer ? Math.round(clamped) : clamped;
}

function parseHttpUrlToken(raw: string): string | null {
  const cleaned = stripTrailingPunctuation(raw);
  const weightMatch = /^(https?:\/\/\S+?)(::-?\d+(?:\.\d+)?)?$/i.exec(cleaned);
  if (!weightMatch) return null;
  const candidate = weightMatch[1]!;
  try {
    const url = new URL(candidate);
    if (
      !url.hostname ||
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      url.username ||
      url.password
    ) {
      return null;
    }
  } catch {
    return null;
  }
  return weightMatch[2] ? `${candidate}${weightMatch[2]}` : candidate;
}

function parseSrefToken(raw: string): string | null {
  const cleaned = stripTrailingPunctuation(raw);
  if (/^random$/i.test(cleaned)) return "random";
  if (NUMERIC_STYLE_CODE_PATTERN.test(cleaned)) return cleaned;
  return parseHttpUrlToken(cleaned);
}

function isStrongProfileCode(cleaned: string): boolean {
  return (
    PROFILE_CODE_WEIGHTED_PATTERN.test(cleaned) || PROFILE_CODE_WITH_DIGIT_PATTERN.test(cleaned)
  );
}

function isProfileCodeShape(token: string): boolean {
  const cleaned = stripTrailingPunctuation(token);
  return isStrongProfileCode(cleaned) || PROFILE_CODE_ALPHA_END_PATTERN.test(cleaned);
}

function isProfileCodeToken(token: string, nextToken: string | undefined): boolean {
  const cleaned = stripTrailingPunctuation(token);
  if (isStrongProfileCode(cleaned)) return true;
  if (!PROFILE_CODE_ALPHA_END_PATTERN.test(cleaned)) return false;
  if (!nextToken || nextToken.startsWith("--")) return true;
  return isStrongProfileCode(stripTrailingPunctuation(nextToken));
}

function pushUnique(list: string[], value: string): void {
  if (!list.includes(value)) list.push(value);
}

function cleanNoSegment(tokens: string[]): string {
  return tokens
    .join(" ")
    .replace(/^[\s,.;:]+|[\s,.;:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function consumeSingleValue(
  tokens: string[],
  index: number,
): { value?: string; nextIndex: number } {
  const next = tokens[index + 1];
  if (next === undefined || next.startsWith("--")) {
    return { nextIndex: index + 1 };
  }
  return { value: next, nextIndex: index + 2 };
}

function consumeUrlArguments(
  tokens: string[],
  index: number,
  parser: (raw: string) => string | null,
): { values: string[]; nextIndex: number } {
  const values: string[] = [];
  let cursor = index + 1;
  while (cursor < tokens.length && !tokens[cursor]!.startsWith("--")) {
    const parsed = parser(tokens[cursor]!);
    if (!parsed) break;
    pushUnique(values, parsed);
    cursor += 1;
  }
  if (values.length === 0 && cursor < tokens.length && !tokens[cursor]!.startsWith("--")) {
    // Drop a single invalid placeholder argument (e.g., `--oref character_name`) so it does not leak.
    cursor += 1;
  }
  return { values, nextIndex: cursor };
}

function parseLine(line: string, state: ParsedMidjourneyState, version: MidjourneyVersion): string {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return "";

  const proseTokens: string[] = [];
  let index = 0;

  while (index < tokens.length) {
    const token = tokens[index]!;
    if (!token.startsWith("--")) {
      proseTokens.push(token);
      index += 1;
      continue;
    }

    const withoutDashes = token.replace(/^-+/, "");
    if (!withoutDashes) {
      const next = tokens[index + 1];
      if (proseTokens.length > 0 && next && !next.startsWith("--")) {
        proseTokens.push("—");
      }
      index += 1;
      continue;
    }

    if (!/^[a-z]/i.test(withoutDashes)) {
      index += 1;
      continue;
    }

    const flag = stripTrailingPunctuation(withoutDashes).toLowerCase();

    switch (flag) {
      case "raw":
        state.rawFromPrompt = true;
        index += 1;
        break;

      case "style": {
        const consumed = consumeSingleValue(tokens, index);
        if (consumed.value && stripTrailingPunctuation(consumed.value).toLowerCase() === "raw") {
          state.rawFromPrompt = true;
        }
        index = consumed.nextIndex;
        break;
      }

      case "hd":
      case "fast":
      case "relax":
      case "turbo":
      case "draft":
      case "stealth":
      case "public":
      case "video":
      case "uplight":
      case "upbeta":
      case "upanime":
      case "test":
      case "testp":
      case "creative":
        index += 1;
        break;

      case "v":
      case "version":
      case "ar":
      case "aspect":
      case "iw":
      case "q":
      case "quality":
      case "r":
      case "repeat":
      case "cw":
      case "sameseed":
        index = consumeSingleValue(tokens, index).nextIndex;
        break;

      case "niji": {
        const next = tokens[index + 1];
        if (next && VERSION_NUMBER_PATTERN.test(stripTrailingPunctuation(next))) {
          index += 2;
        } else {
          index += 1;
        }
        break;
      }

      case "cref":
        index = consumeUrlArguments(tokens, index, parseHttpUrlToken).nextIndex;
        break;

      case "oref": {
        const consumed = consumeUrlArguments(tokens, index, parseHttpUrlToken);
        if (version === "7") {
          for (const url of consumed.values) pushUnique(state.oref, url);
        }
        index = consumed.nextIndex;
        break;
      }

      case "ow": {
        const consumed = consumeSingleValue(tokens, index);
        const value = parseBoundedNumber(consumed.value, 0, 1000, true);
        if (value !== undefined) state.ow = value;
        index = consumed.nextIndex;
        break;
      }

      case "sref": {
        const consumed = consumeUrlArguments(tokens, index, parseSrefToken);
        for (const entry of consumed.values) pushUnique(state.sref, entry);
        index = consumed.nextIndex;
        break;
      }

      case "sw": {
        const consumed = consumeSingleValue(tokens, index);
        const value = parseBoundedNumber(consumed.value, 0, 1000, true);
        if (value !== undefined) state.sw = value;
        index = consumed.nextIndex;
        break;
      }

      case "sv": {
        const consumed = consumeSingleValue(tokens, index);
        const value = parseBoundedNumber(consumed.value, 1, 6, true);
        if (value !== undefined) state.sv = value;
        index = consumed.nextIndex;
        break;
      }

      case "s":
      case "stylize": {
        const consumed = consumeSingleValue(tokens, index);
        const value = parseBoundedNumber(consumed.value, 0, 1000, true);
        if (value !== undefined) state.stylize = value;
        index = consumed.nextIndex;
        break;
      }

      case "c":
      case "chaos": {
        const consumed = consumeSingleValue(tokens, index);
        const value = parseBoundedNumber(consumed.value, 0, 100, false);
        if (value !== undefined) state.chaos = value;
        index = consumed.nextIndex;
        break;
      }

      case "w":
      case "weird": {
        const consumed = consumeSingleValue(tokens, index);
        const value = parseBoundedNumber(consumed.value, 0, 3000, true);
        if (value !== undefined) state.weird = value;
        index = consumed.nextIndex;
        break;
      }

      case "seed": {
        const consumed = consumeSingleValue(tokens, index);
        const value = parseBoundedNumber(consumed.value, 0, 4294967295, true);
        if (value !== undefined) state.seed = value;
        index = consumed.nextIndex;
        break;
      }

      case "stop": {
        const consumed = consumeSingleValue(tokens, index);
        const value = parseBoundedNumber(consumed.value, 10, 100, true);
        if (value !== undefined) state.stop = value;
        index = consumed.nextIndex;
        break;
      }

      case "exp": {
        const consumed = consumeSingleValue(tokens, index);
        const value = parseBoundedNumber(consumed.value, 0, 100, true);
        if (value !== undefined) state.exp = value;
        index = consumed.nextIndex;
        break;
      }

      case "tile":
        state.tile = true;
        index += 1;
        break;

      case "p":
      case "profile": {
        let cursor = index + 1;
        // A run of code-shaped tokens that reaches the next flag or the end of the line is all
        // codes, as Midjourney reads it. This keeps emitted `--p abc123 random portrait` stable
        // when the output is normalized again.
        let runEnd = cursor;
        while (
          runEnd < tokens.length &&
          !tokens[runEnd]!.startsWith("--") &&
          isProfileCodeShape(tokens[runEnd]!)
        ) {
          runEnd += 1;
        }
        if (runEnd > cursor && (runEnd === tokens.length || tokens[runEnd]!.startsWith("--"))) {
          for (; cursor < runEnd; cursor += 1) {
            pushUnique(state.profileCodes, stripTrailingPunctuation(tokens[cursor]!));
          }
        }
        while (
          cursor < tokens.length &&
          !tokens[cursor]!.startsWith("--") &&
          isProfileCodeToken(tokens[cursor]!, tokens[cursor + 1])
        ) {
          pushUnique(state.profileCodes, stripTrailingPunctuation(tokens[cursor]!));
          cursor += 1;
        }
        index = cursor;
        break;
      }

      case "no": {
        const collected: string[] = [];
        let cursor = index + 1;
        while (cursor < tokens.length && !tokens[cursor]!.startsWith("--")) {
          collected.push(tokens[cursor]!);
          cursor += 1;
        }
        const cleaned = cleanNoSegment(collected);
        if (cleaned) pushUnique(state.noTerms, cleaned);
        index = cursor;
        break;
      }

      default:
        // Unknown `--flag`: never pass unrecognized `--` flags to Midjourney.
        proseTokens.push(withoutDashes);
        index += 1;
        break;
    }
  }

  return proseTokens.join(" ").trim();
}

function createEmptyState(): ParsedMidjourneyState {
  return {
    rawFromPrompt: false,
    tile: false,
    profileCodes: [],
    sref: [],
    oref: [],
    noTerms: [],
  };
}

function parseParts(parts: string[], version: MidjourneyVersion) {
  const state = createEmptyState();
  const proseParts: string[] = [];

  for (const rawPart of parts) {
    const precleaned = normalizeSmartDashFlags(
      normalizeMalformedDoubleColons(stripDiscordCommandPrefix(normalizeControlChars(rawPart))),
    );
    const cleanedLines = precleaned.split("\n").map((line) => parseLine(line, state, version));
    // Flags parsed out of the line can leave a Discord prefix at the start of the prose
    // (`--s 100 /imagine cat`); strip it here too so the output is stable.
    const joined = stripDiscordCommandPrefix(cleanedLines.join("\n"))
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (joined) proseParts.push(joined);
  }

  return { prose: proseParts.join("\n\n").trim(), state };
}

function formatParameters(
  state: ParsedMidjourneyState,
  options: {
    hoistRaw: boolean;
    hasReferenceImages: boolean;
    structuredStylize?: number;
    emitNo: boolean;
  },
): string[] {
  const params: string[] = [];

  if (options.structuredStylize === undefined && state.stylize !== undefined) {
    params.push(`--s ${state.stylize}`);
  }
  if (state.chaos !== undefined) params.push(`--c ${state.chaos}`);
  if (state.weird !== undefined) params.push(`--w ${state.weird}`);
  if (state.exp !== undefined) params.push(`--exp ${state.exp}`);
  if (state.stop !== undefined) params.push(`--stop ${state.stop}`);
  if (state.seed !== undefined) params.push(`--seed ${state.seed}`);
  if (state.tile && !options.hasReferenceImages) params.push("--tile");
  if (state.profileCodes.length > 0) {
    params.push(`--p ${state.profileCodes.join(" ")}`);
  }
  if (state.sref.length > 0) {
    params.push(`--sref ${state.sref.join(" ")}`);
    if (state.sw !== undefined) params.push(`--sw ${state.sw}`);
    if (state.sv !== undefined) params.push(`--sv ${state.sv}`);
  }
  if (state.oref.length > 0) {
    params.push(`--oref ${state.oref.join(" ")}`);
    if (state.ow !== undefined) params.push(`--ow ${state.ow}`);
  }
  if (!options.hoistRaw && state.rawFromPrompt) {
    params.push("--raw");
  }
  if (options.emitNo && state.noTerms.length > 0) {
    params.push(`--no ${state.noTerms.join(", ")}`);
  }

  return params;
}

function sanitizeNegativePrompt(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const cleaned = normalizeControlChars(value)
    .replace(/\n+/g, ", ")
    .replace(/(?:^|,\s*)--no\b\s*/gi, "")
    .replace(/(?:^|\s)--+\S*/g, "")
    // Collapse a whole run of empty segments at once, so a second pass has nothing left to do.
    .replace(/\s*,(?:\s*,)+/g, ", ")
    .replace(/^[\s,]+|[\s,]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || undefined;
}

function mergeNegativeTerms(
  structured: string | undefined,
  inlineTerms: string[],
): string | undefined {
  const segments: string[] = [];
  if (structured) pushUnique(segments, structured);
  for (const term of inlineTerms) {
    if (!segments.some((existing) => existing.toLowerCase() === term.toLowerCase())) {
      segments.push(term);
    }
  }
  return segments.length > 0 ? segments.join(", ") : undefined;
}

/**
 * Compiles one or more prompt sections (user prompt, Brand Kit, Moodboard, visibleCopy)
 * into a single Midjourney-safe prompt with all surviving parameters placed at the end.
 */
export function compileMidjourneyPromptParts(
  parts: string[],
  version: MidjourneyVersion = "8.2",
): string {
  const { prose, state } = parseParts(parts, version);
  const params = formatParameters(state, {
    hoistRaw: false,
    hasReferenceImages: false,
    emitNo: true,
  });
  if (!params.length) return prose;
  return prose ? `${prose} ${params.join(" ")}` : params.join(" ");
}

/**
 * Normalizes a Midjourney prompt and optional negativePrompt right before APIMart submission.
 * Strips Discord prefixes, malformed `--` syntax, unknown flags, version-incompatible flags,
 * and flags owned by APIMart's structured JSON fields; hoists `--raw`/`--style raw` to
 * `rawFromPrompt`; reconciles `--no` with `negativePrompt`; and guarantees all surviving
 * native parameters sit cleanly at the end of `prompt`.
 */
export function normalizeApimartMidjourneyPrompt(
  input: NormalizeApimartMidjourneyPromptInput,
): NormalizedApimartMidjourneyPrompt {
  const { prose, state } = parseParts([input.prompt], input.version);
  if (!prose) {
    if (state.rawFromPrompt) {
      throw new Error("Midjourney prompt must include a description besides Raw parameters");
    }
    throw new Error("Midjourney prompt must include a description besides parameters");
  }

  const cleanedNegative = sanitizeNegativePrompt(input.negativePrompt);
  const negativePrompt = cleanedNegative
    ? mergeNegativeTerms(cleanedNegative, state.noTerms)
    : undefined;

  const params = formatParameters(state, {
    hoistRaw: true,
    hasReferenceImages: Boolean(input.hasReferenceImages),
    structuredStylize: input.stylize,
    emitNo: negativePrompt === undefined,
  });

  const prompt = params.length > 0 ? `${prose} ${params.join(" ")}` : prose;
  return {
    prompt,
    ...(negativePrompt ? { negativePrompt } : {}),
    rawFromPrompt: state.rawFromPrompt,
  };
}
