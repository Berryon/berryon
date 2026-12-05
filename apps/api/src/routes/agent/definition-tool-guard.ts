import type { AgentContextInput } from "@repo/shared";

const ARTIFACT_ALTERNATIVES = /\b(?:or|and\/or)\b|[/／|]|或|或者|还是/i;
const DEFINITION_DOCUMENT =
  /(?:产品|设计|视觉|创意|品牌).{0,32}(?:定义|说明|简报|规格)|\b(?:product|design|visual|creative|brand)\b.{0,48}\b(?:definition|brief|spec(?:ification)?)\b/i;
const NAMED_IDENTITY_DEFINITION =
  /品牌.{0,32}(?:定义|说明|简报|规格)|\b(?:brand|identity|naming)\b.{0,48}\b(?:definition|brief|spec(?:ification)?)\b/i;
const IDENTITY_NAME_REQUEST =
  /(?:品牌|产品|系列|活动|项目)(?:名|名称|命名)|\b(?:brand|product|campaign|series|event|project)\s+(?:name|naming)\b/i;
const NON_COMMITTED_IDENTITY =
  /(?:待定|暂定|未定|未命名|占位|候选名|\b(?:tbd|to be determined|unnamed|placeholder|working title)\b)|^(?:品牌)?(?:方向|方案|概念|选项|direction|concept|option)\s*[-_A-Z0-9一二三四五六七八九十]+$/i;
const PRESERVE_CONSTRAINT_REQUEST =
  /(?:颜色|字体|字形|气质|包装感觉|包装形式|核心卖点|必须保留|必须保持|不可改变|不能改变|约束|规范)|\b(?:color|typography|typeface|tone|packaging|must preserve|must keep|constraint|rule)\b/i;
const AVOID_CONSTRAINT_REQUEST =
  /(?:必须避免|需要避免|不得|不可|禁止|禁用|不要使用|不能使用|避免的表达)|\b(?:must avoid|must not|do not use|forbidden|prohibited|avoid)\b/i;
const CONSTRAINT_CHANGE_REQUEST =
  /(?:修改|更改|更新|新增|追加|补充|删除|移除|解除|允许|不再)[^。！？!?\n]{0,32}(?:约束|规则|规范|必须保留|必须避免|禁用|禁止)|(?:约束|规则|规范|必须保留|必须避免|禁用|禁止)[^。！？!?\n]{0,32}(?:修改|更改|更新|新增|追加|补充|删除|移除|解除|允许|不再)|\b(?:change|update|add|append|remove|drop|allow|relax)\b[^.!?\n]{0,48}\b(?:constraint|rule|requirement|must preserve|must avoid|forbidden)\b/i;
const CONSTRAINT_CHANGE_ACTION =
  /(?:修改|更改|更新|新增|追加|补充|删除|移除|解除|允许|不再)|\b(?:change|update|add|append|remove|drop|allow|relax)\b/gi;
const NEGATED_CHANGE_PREFIX =
  /(?:不要|不得|不能|不应|无需|无须|别|禁止|避免|\b(?:do not|don't|dont|must not|should not|never|without)\b).{0,12}$/i;
const CONTINUITY_REQUEST =
  /(?:按.{0,12}(?:定义|说明|简报|规格)|基于|沿用|延续|保持|保留|同一|相同|当前|品牌(?:系统|气质|识别|定义)|\b(?:based on|according to|same|existing|current|preserve|retain|continue)\b.{0,40}\b(?:brief|spec|definition|identity|brand|design|reference)?)/i;
const NEGATION_BEFORE_CONSTRAINT =
  /(?:避免|不要|不使用|不得|不可|禁止|禁用|排除|省略|移除|去掉|删除|\b(?:without|avoid|do not|don't|dont|must not|not|no)\b).{0,24}$/i;

export type DefinitionArtifactViolation =
  | "MISSING_PRIMARY_ARTIFACT"
  | "AMBIGUOUS_PRIMARY_ARTIFACT"
  | "MISSING_DEFINITION_IDENTITY"
  | "NON_COMMITTED_DEFINITION_IDENTITY"
  | "MISSING_DEFINITION_CONSTRAINTS";
export type CommittedConstraintViolation =
  | "COMMITTED_CONSTRAINT_CONFLICT"
  | "UNAUTHORIZED_COMMITTED_CONSTRAINT_CHANGE";
export type ExactListViolation = "EXACT_LIST_MISMATCH";

interface CommittedConstraints {
  preserve: string[];
  avoid: string[];
}

export interface CommittedConstraintAnchor extends CommittedConstraints {
  shapeId: string;
}

const CHINESE_EXACT_LIST =
  /(?:只|仅)(?:列|写|加|追加|补充|保留)(?:出|入)?(?:这|以下)?\s*([一二三四五六七八九十\d]+)\s*(?:项|条|个)[^：:\n]{0,16}[：:]\s*([^。！？!?\n]+)/i;
const CHINESE_TRAILING_EXACT_LIST =
  /(?:只|仅)(?:列|写|加|追加|补充|保留)(?:出|入)?\s*([^。！？!?\n]{1,160}?)\s*([一二三四五六七八九十\d]+)\s*(?:项|条|个)/i;
const ENGLISH_EXACT_LIST =
  /(?:only|exactly)\s+(?:list|include|append|add|write)?\s*(?:these\s+)?(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+items?[^:\n]{0,16}:\s*([^.!?\n]+)/i;
const LIST_DETAIL_REQUEST =
  /(?:每项|分别).{0,16}(?:说明|解释|补充|展开|详情|细节|要点)|\beach item\b.{0,40}\b(?:detail|explain|description|sub-?points?)\b/i;
const ORDERED_LIST_ITEM = /^(?:\d+[.)、]|[一二三四五六七八九十]+[、.)）])\s*(.+)$/;
const BULLET_LIST_ITEM = /^[-*•·]\s*(.+)$/;
const NUMBER_WORDS: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

export function detectDefinitionArtifactViolation(
  toolCalls?: Array<{ toolName: string; args: unknown }>,
  trustedUserText = "",
): DefinitionArtifactViolation | null {
  const scriptCall = toolCalls?.find((tool) => tool.toolName === "create_script");
  if (!scriptCall?.args || typeof scriptCall.args !== "object") return null;
  const input = scriptCall.args as Record<string, unknown>;
  const context = `${typeof input.title === "string" ? input.title : ""}\n${trustedUserText}`;
  if (!DEFINITION_DOCUMENT.test(context) && !IDENTITY_NAME_REQUEST.test(context)) return null;
  if (typeof input.primaryArtifact !== "string" || input.primaryArtifact.trim().length === 0) {
    return "MISSING_PRIMARY_ARTIFACT";
  }
  if (ARTIFACT_ALTERNATIVES.test(input.primaryArtifact)) return "AMBIGUOUS_PRIMARY_ARTIFACT";
  const needsIdentity =
    NAMED_IDENTITY_DEFINITION.test(context) || IDENTITY_NAME_REQUEST.test(context);
  if (needsIdentity) {
    if (
      typeof input.committedIdentity !== "string" ||
      input.committedIdentity.trim().length === 0
    ) {
      return "MISSING_DEFINITION_IDENTITY";
    }
    if (NON_COMMITTED_IDENTITY.test(input.committedIdentity.trim())) {
      return "NON_COMMITTED_DEFINITION_IDENTITY";
    }
  }
  const needsPreserve = PRESERVE_CONSTRAINT_REQUEST.test(trustedUserText);
  const needsAvoid = AVOID_CONSTRAINT_REQUEST.test(trustedUserText);
  if (!needsPreserve && !needsAvoid) return null;
  const constraints = readCommittedConstraints(input.committedConstraints);
  if (
    !constraints ||
    (needsPreserve && constraints.preserve.length === 0) ||
    (needsAvoid && constraints.avoid.length === 0)
  ) {
    return "MISSING_DEFINITION_CONSTRAINTS";
  }
  return null;
}

export function buildDefinitionArtifactCorrection(violation: DefinitionArtifactViolation): string {
  if (violation === "MISSING_DEFINITION_CONSTRAINTS") {
    return "[System correction: This formal definition commits durable design rules, but committedConstraints is missing or incomplete. Call create_script again with short atomic phrases from the same visible document: preserve contains approved invariants and avoid contains forbidden cues. Do not include provisional ideas.]";
  }
  if (
    violation === "MISSING_DEFINITION_IDENTITY" ||
    violation === "NON_COMMITTED_DEFINITION_IDENTITY"
  ) {
    return "[System correction: This canvas definition must provide one exact committedIdentity because the user asked for a named identity. A placeholder, working title, direction label, or list of alternatives is not committed. If the user delegated naming, choose one exact name and call create_script again with it; make the visible document treat that same name as committed. If the user reserved the naming decision, ask one concise clarification without creating the definition.]";
  }
  const reason =
    violation === "AMBIGUOUS_PRIMARY_ARTIFACT"
      ? "primaryArtifact still names alternatives."
      : "primaryArtifact is missing.";
  return `[System correction: ${reason} For a product or design definition, choose one exact primary deliverable form and intended use when the user delegated that decision. Call create_script again with that single primaryArtifact, and make the document treat any other ideas only as extensions, not peer deliverables.]`;
}

export function extractCommittedConstraintAnchors(
  canvasContext?: Pick<AgentContextInput, "shapes">,
): CommittedConstraintAnchor[] {
  return (canvasContext?.shapes ?? []).flatMap((shape) => {
    const constraints = readCommittedConstraints(shape.props?.committedConstraints);
    return constraints ? [{ shapeId: shape.id, ...constraints }] : [];
  });
}

export function detectCommittedConstraintViolation(
  toolCalls: Array<{ toolName: string; args: unknown }> | undefined,
  trustedUserText: string,
  anchors: CommittedConstraintAnchor[],
): CommittedConstraintViolation | null {
  if (anchors.length === 0 || hasConstraintChangeRequest(trustedUserText)) return null;
  for (const tool of toolCalls ?? []) {
    if (!tool.args || typeof tool.args !== "object") continue;
    const input = tool.args as Record<string, unknown>;
    const targetAnchors =
      tool.toolName === "update_script"
        ? anchors.filter((anchor) => anchor.shapeId === input.shapeId)
        : [];
    if (targetAnchors.length > 0 && input.committedConstraints !== undefined) {
      return "UNAUTHORIZED_COMMITTED_CONSTRAINT_CHANGE";
    }
    const relevantAnchors =
      tool.toolName === "update_script"
        ? targetAnchors
        : CONTINUITY_REQUEST.test(trustedUserText)
          ? anchors
          : [];
    if (relevantAnchors.length !== 1) continue;
    const candidateText = [input.content, input.prompt, input.artifactIntent]
      .filter((value): value is string => typeof value === "string")
      .join("\n");
    if (
      relevantAnchors[0].avoid
        .flatMap(splitConstraintAnchors)
        .some((constraint) => containsAffirmativeConstraint(candidateText, constraint))
    ) {
      return "COMMITTED_CONSTRAINT_CONFLICT";
    }
  }
  return null;
}

export function detectExactListViolation(
  toolCalls: Array<{ toolName: string; args: unknown }> | undefined,
  trustedUserText: string,
): ExactListViolation | null {
  const request = readExactListRequest(trustedUserText);
  if (!request) return null;
  for (const tool of toolCalls ?? []) {
    if (!["create_script", "update_script"].includes(tool.toolName)) continue;
    if (!tool.args || typeof tool.args !== "object") continue;
    const content = (tool.args as Record<string, unknown>).content;
    if (typeof content !== "string") return "EXACT_LIST_MISMATCH";
    const actualItems = readListItems(content, request.allowDetails);
    if (
      actualItems.length !== request.items.length ||
      actualItems.some(
        (item, index) => normalizeListItem(item) !== normalizeListItem(request.items[index] ?? ""),
      )
    ) {
      return "EXACT_LIST_MISMATCH";
    }
  }
  return null;
}

export function buildExactListCorrection(): string {
  return "[System correction: The user explicitly constrained this canvas text to an exact list. Retry the same script tool with exactly the requested item labels in the requested order. Do not add subordinate bullets, explanations, examples, or unrequested items unless the user explicitly asked for per-item detail.]";
}

export function buildCommittedConstraintCorrection(
  violation: CommittedConstraintViolation,
): string {
  if (violation === "UNAUTHORIZED_COMMITTED_CONSTRAINT_CHANGE") {
    return "[System correction: The target definition has application-owned committedConstraints, but the current user did not explicitly change those rules. Omit committedConstraints and retry the same tool without changing the committed state.]";
  }
  return "[System correction: The proposed tool call affirmatively reintroduces a cue forbidden by the target definition's application-owned committedConstraints. Remove that cue and retry the same requested action. A forbidden cue may appear only in an explicit negative statement that keeps it excluded, unless the current user directly changes the constraint.]";
}

function readCommittedConstraints(value: unknown): CommittedConstraints | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const preserve = readConstraintStrings(record.preserve);
  const avoid = readConstraintStrings(record.avoid);
  return preserve.length > 0 || avoid.length > 0 ? { preserve, avoid } : null;
}

function readExactListRequest(text: string) {
  const leadingMatch = CHINESE_EXACT_LIST.exec(text) ?? ENGLISH_EXACT_LIST.exec(text);
  const trailingMatch = leadingMatch ? null : CHINESE_TRAILING_EXACT_LIST.exec(text);
  const count = readListCount(leadingMatch?.[1] ?? trailingMatch?.[2] ?? "");
  if (!count) return null;
  const items = (leadingMatch?.[2] ?? trailingMatch?.[1] ?? "")
    .split(/[、,，;；]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, count);
  if (items.length !== count) return null;
  return { items, allowDetails: LIST_DETAIL_REQUEST.test(text) };
}

function readListCount(value: string) {
  const numeric = Number.parseInt(value, 10);
  if (Number.isInteger(numeric) && numeric > 0 && numeric <= 10) return numeric;
  return NUMBER_WORDS[value.toLowerCase()];
}

function readListItems(content: string, allowDetails: boolean) {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const ordered = lines.flatMap((line) => {
    const match = ORDERED_LIST_ITEM.exec(line);
    return match?.[1] ? [match[1]] : [];
  });
  if (allowDetails && ordered.length > 0) return ordered;
  const marked = lines.flatMap((line) => {
    const match = ORDERED_LIST_ITEM.exec(line) ?? BULLET_LIST_ITEM.exec(line);
    return match?.[1] ? [match[1]] : [];
  });
  if (marked.length > 0) return marked;
  const unheaded = lines.filter((line) => !/^(?:交付|检查|待办)?清单$|^list$/i.test(line));
  return unheaded
    .join("、")
    .split(/[、,，;；]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeListItem(value: string) {
  return value
    .toLowerCase()
    .replace(/^[“”"'「」『』]+|[“”"'「」『』。：:；;,.，]+$/g, "")
    .replace(/\s+/g, "");
}

function readConstraintStrings(value: unknown) {
  return Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
}

function hasConstraintChangeRequest(text: string) {
  const pattern = new RegExp(
    CONSTRAINT_CHANGE_REQUEST.source,
    `${CONSTRAINT_CHANGE_REQUEST.flags}g`,
  );
  for (const match of text.matchAll(pattern)) {
    const matchStart = match.index;
    for (const action of match[0].matchAll(CONSTRAINT_CHANGE_ACTION)) {
      const actionIndex = matchStart + action.index;
      const prefix = text.slice(Math.max(0, actionIndex - 24), actionIndex);
      if (!NEGATED_CHANGE_PREFIX.test(prefix)) return true;
    }
  }
  return false;
}

function splitConstraintAnchors(value: string) {
  return value
    .split(/[、,，;；/／|+＋&]|\b(?:and|or)\b/gi)
    .map((item) =>
      item
        .replace(
          /^(?:避免|不要|不使用|不得|不可|禁止|禁用|排除|without|avoid|do not|don't|must not)\s*/i,
          "",
        )
        .trim(),
    )
    .filter((item) => normalizeConstraintText(item).length >= 2);
}

function containsAffirmativeConstraint(text: string, constraint: string) {
  const normalizedText = normalizeConstraintText(text);
  const normalizedConstraint = normalizeConstraintText(constraint);
  let index = normalizedText.indexOf(normalizedConstraint);
  while (index >= 0) {
    const prefix = normalizedText.slice(Math.max(0, index - 32), index);
    if (!NEGATION_BEFORE_CONSTRAINT.test(prefix)) return true;
    index = normalizedText.indexOf(normalizedConstraint, index + normalizedConstraint.length);
  }
  return false;
}

function normalizeConstraintText(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase("en-US").replace(/\s+/g, " ").trim();
}
