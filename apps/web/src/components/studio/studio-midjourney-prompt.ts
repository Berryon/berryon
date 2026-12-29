import type { AIModel, AspectRatio, MidjourneyOptions } from "@repo/shared";

type MidjourneyVersion = "7" | "8.1" | "8.2";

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

function versionForModel(modelId: AIModel): MidjourneyVersion | null {
  if (modelId === "midjourney-v7") return "7";
  if (modelId === "midjourney-v8.1") return "8.1";
  if (modelId === "midjourney-v8.2") return "8.2";
  return null;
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
  return value
    .replace(/:{3,}/g, "::")
    .replace(/(^|\n)\s*--::(?:-?\d+(?:\.\d+)?)?(?=\s|$|[,.;:!?])/g, "$1")
    .replace(/(\S)\s*--::(-?\d+(?:\.\d+)?)?/g, (_match, prev: string, weight?: string) =>
      weight ? `${prev}::${weight}` : `${prev}::`,
    )
    .replace(/:{3,}/g, "::");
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
        return `${prefix}--${splitAttached[1]?.toLowerCase()} ${splitAttached[2]}${attached ?? ""}`;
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
  const candidate = weightMatch[1];
  if (!candidate) return null;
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
  while (cursor < tokens.length && !tokens[cursor]?.startsWith("--")) {
    const token = tokens[cursor];
    if (!token) break;
    const parsed = parser(token);
    if (!parsed) break;
    pushUnique(values, parsed);
    cursor += 1;
  }
  if (values.length === 0 && cursor < tokens.length && !tokens[cursor]?.startsWith("--")) {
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
    const token = tokens[index];
    if (!token) break;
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
        let runEnd = cursor;
        while (
          runEnd < tokens.length &&
          tokens[runEnd] !== undefined &&
          !tokens[runEnd]?.startsWith("--") &&
          isProfileCodeShape(tokens[runEnd] ?? "")
        ) {
          runEnd += 1;
        }
        if (runEnd > cursor && (runEnd === tokens.length || tokens[runEnd]?.startsWith("--"))) {
          for (; cursor < runEnd; cursor += 1) {
            pushUnique(state.profileCodes, stripTrailingPunctuation(tokens[cursor] ?? ""));
          }
        }
        while (
          cursor < tokens.length &&
          tokens[cursor] !== undefined &&
          !tokens[cursor]?.startsWith("--") &&
          isProfileCodeToken(tokens[cursor] ?? "", tokens[cursor + 1])
        ) {
          pushUnique(state.profileCodes, stripTrailingPunctuation(tokens[cursor] ?? ""));
          cursor += 1;
        }
        index = cursor;
        break;
      }

      case "no": {
        const collected: string[] = [];
        let cursor = index + 1;
        while (
          cursor < tokens.length &&
          tokens[cursor] !== undefined &&
          !tokens[cursor]?.startsWith("--")
        ) {
          collected.push(tokens[cursor] ?? "");
          cursor += 1;
        }
        const cleaned = cleanNoSegment(collected);
        if (cleaned) pushUnique(state.noTerms, cleaned);
        index = cursor;
        break;
      }

      default:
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

export function inspectStudioMidjourneyPrompt(input: {
  modelId: AIModel;
  prompt: string;
  aspectRatio: AspectRatio;
  midjourneyOptions: MidjourneyOptions;
  hasReferenceImages: boolean;
}): { hasProse: boolean; compiledLength: number } | null {
  const version = versionForModel(input.modelId);
  if (!version) return null;
  if (!input.prompt.trim()) {
    return { hasProse: false, compiledLength: 0 };
  }
  const { prose, state } = parseParts([input.prompt], version);
  if (!prose) {
    return { hasProse: false, compiledLength: 0 };
  }
  const params = formatParameters(state, {
    hoistRaw: true,
    hasReferenceImages: input.hasReferenceImages,
    structuredStylize: undefined,
    emitNo: true,
  });
  const normalizedPrompt = params.length > 0 ? `${prose} ${params.join(" ")}` : prose;
  const size = input.aspectRatio !== "auto" ? input.aspectRatio : "1:1";
  const compiled = [
    normalizedPrompt,
    `--v ${version}`,
    `--ar ${size}`,
    input.hasReferenceImages ? `--iw ${input.midjourneyOptions.referenceStrength ?? 1}` : "",
    version !== "7" && input.midjourneyOptions.hd ? "--hd" : "",
    input.midjourneyOptions.raw || state.rawFromPrompt ? "--raw" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return { hasProse: true, compiledLength: compiled.length };
}
