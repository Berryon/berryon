import type { AgentContextInput } from "@repo/shared";

const GENERATION_TOOL_NAMES = new Set(["generate_image", "generate_video", "create_character"]);
const ARTIFACT_INTENT_ALTERNATIVES = /\b(?:or|and\/or)\b|[/／|]|或|或者|还是/i;
const YEAR_LIKE_MARKER = /(?<!\d)(?:1\d{3}|20\d{2}|21\d{2})(?!\d)/g;
const PROVENANCE_MARKER =
  /(?:\b(?:engraved|printed|visible|small|historic|historical|founding|establishment)\b.{0,24}\b(?:date|year)\b|\b(?:date|year)\b.{0,24}\b(?:mark|number|text|label|engraving|stamp)\b|\b(?:est\.?|established|since|founded)\b|(?:刻|印|标|显示|小|历史|创立|成立).{0,12}(?:日期|年份|年代数字)|(?:日期|年份|年代数字).{0,12}(?:标记|编号|文字|刻字))/i;
const NEGATED_PROVENANCE_MARKER =
  /(?:\b(?:no|without|do not|don't|avoid|omit|exclude|remove)\b|不要|不含|避免|省略|移除|去掉|删除).{0,40}(?:\b(?:date|year|est\.?|established|since|founded)\b|日期|年份|年代数字)/gi;
const IDENTITY_CONTINUITY_REQUEST =
  /(?:按.{0,12}(?:定义|说明|简报|规格)|基于|沿用|延续|保持|保留|同一|相同|当前|品牌(?:系统|气质|识别|定义)|\b(?:based on|according to|same|existing|current|preserve|retain|continue)\b.{0,40}\b(?:brief|spec|definition|identity|brand|design|reference)?)/i;
const IDENTITY_REPLACEMENT_REQUEST =
  /(?:更名|改名|重命名|换(?:一个|成)?品牌|不要.{0,16}(?:旧|当前|原).{0,8}品牌|(?:另一个)?新品牌|\b(?:rename|rebrand|new brand|different brand|replace the brand|change the brand name)\b)/i;
const HAN_TOKEN = /^\p{Script=Han}+$/u;

type GenerationToolCall = { toolName: string; args: unknown };

export type GenerationArtifactIntentViolation =
  | "MISSING_ARTIFACT_INTENT"
  | "AMBIGUOUS_ARTIFACT_INTENT";
export type GenerationProvenanceViolation = "UNSUPPORTED_FACTUAL_MARKER";
export type GenerationIdentityContinuityViolation =
  | "MISSING_COMMITTED_IDENTITY"
  | "AMBIGUOUS_COMMITTED_IDENTITY";

export function detectGenerationArtifactIntentViolation(
  toolCalls?: GenerationToolCall[],
): GenerationArtifactIntentViolation | null {
  const imageCall = toolCalls?.find((tool) => tool.toolName === "generate_image");
  if (!imageCall) return null;
  if (!imageCall.args || typeof imageCall.args !== "object") return "MISSING_ARTIFACT_INTENT";
  const intent = (imageCall.args as Record<string, unknown>).artifactIntent;
  if (typeof intent !== "string" || intent.trim().length === 0) {
    return "MISSING_ARTIFACT_INTENT";
  }
  return ARTIFACT_INTENT_ALTERNATIVES.test(intent) ? "AMBIGUOUS_ARTIFACT_INTENT" : null;
}

export function detectGenerationProvenanceViolation(
  toolCalls: GenerationToolCall[] | undefined,
  trustedUserText: string,
): GenerationProvenanceViolation | null {
  const generationCall = toolCalls?.find((tool) => GENERATION_TOOL_NAMES.has(tool.toolName));
  if (!generationCall?.args || typeof generationCall.args !== "object") return null;
  const prompt = (generationCall.args as Record<string, unknown>).prompt;
  if (typeof prompt !== "string") return null;

  const trustedYears = new Set(trustedUserText.match(YEAR_LIKE_MARKER) ?? []);
  if ((prompt.match(YEAR_LIKE_MARKER) ?? []).some((year) => !trustedYears.has(year))) {
    return "UNSUPPORTED_FACTUAL_MARKER";
  }
  const requestedProvenance = hasPositiveProvenanceMarker(trustedUserText);
  return hasPositiveProvenanceMarker(prompt) && !requestedProvenance
    ? "UNSUPPORTED_FACTUAL_MARKER"
    : null;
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
  if (typeof prompt !== "string" || typeof artifactIntent !== "string") return input;
  return {
    ...input,
    prompt: containsIdentity(prompt, identity.tokens)
      ? prompt
      : `${prompt.trim()}\nUse the exact committed identity name "${identity.value}" verbatim.`,
    artifactIntent: containsIdentity(artifactIntent, identity.tokens)
      ? artifactIntent
      : `${identity.value}: ${artifactIntent}`.slice(0, 160),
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
    typeof artifactIntent === "string" &&
    containsIdentity(prompt, identityAnchor) &&
    containsIdentity(artifactIntent, identityAnchor)
    ? null
    : "MISSING_COMMITTED_IDENTITY";
}

export function buildGenerationIdentityContinuityCorrection(
  violation: GenerationIdentityContinuityViolation = "MISSING_COMMITTED_IDENTITY",
): string {
  return violation === "AMBIGUOUS_COMMITTED_IDENTITY"
    ? "[System correction: This request depends on a committed identity, but the current canvas contains multiple committed identities and the user did not select one by exact name. Ask one concise clarification and do not call a paid generation tool.]"
    : "[System correction: This paid image request depends on one application-owned committedIdentity, but the provider prompt or artifactIntent omitted or generalized it. Repeat the exact committedIdentity in both the English prompt and artifactIntent; placeholders such as “the brand name” or “same identity” are not preservation. Then call the image tool again without changing the requested artifact.]";
}

export function buildGenerationProvenanceCorrection(): string {
  return "[System correction: The paid generation prompt introduced a date, year, or historical provenance marker that the user's messages did not supply. Remove it completely; do not replace it with another invented marker. Preserve only factual-looking markers explicitly provided by the user, then call the generation tool again.]";
}

export function buildArtifactIntentCorrection(
  violation: GenerationArtifactIntentViolation,
): string {
  return violation === "AMBIGUOUS_ARTIFACT_INTENT"
    ? "[System correction: The paid image request still contains multiple artifact forms. Do not choose for the user or call any tool in this turn. Ask one concise clarification that names the unresolved forms.]"
    : "[System correction: Before paid image generation, provide one exact artifactIntent naming a concrete artifact form and intended use. If the context still contains alternatives, ask one concise clarification without calling a tool.]";
}

function hasPositiveProvenanceMarker(text: string): boolean {
  return PROVENANCE_MARKER.test(text.replace(NEGATED_PROVENANCE_MARKER, ""));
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
