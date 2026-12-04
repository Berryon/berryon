import type { OutputProcessor } from "@mastra/core/processors";
import { type AgentVisibleTextBoundary, stripKnownCanvasMetadata } from "./agent-visible-text";
import {
  buildCommittedConstraintCorrection,
  buildDefinitionArtifactCorrection,
  buildExactListCorrection,
  type CommittedConstraintAnchor,
  detectCommittedConstraintViolation,
  detectDefinitionArtifactViolation,
  detectExactListViolation,
} from "./definition-tool-guard";
import {
  needsNarrationReviewCorrection,
  type ReviewNarration,
} from "./deliverables/narration-review";
import {
  needsInventoryCorrection,
  type PackProgress,
  progressMarker,
} from "./deliverables/progress";
import {
  buildGenerationIdentityContinuityCorrection,
  buildGenerationProvenanceCorrection,
  detectGenerationIdentityContinuityViolation,
  unsupportedGenerationCopy,
} from "./generation-tool-guard";
import {
  type AgentResponseLanguage,
  buildResponseLanguageCorrection,
  detectResponseLanguageMismatch,
  formatResponseLanguageDirective,
} from "./response-language";

export {
  buildCommittedConstraintCorrection,
  buildDefinitionArtifactCorrection,
  buildExactListCorrection,
  type CommittedConstraintAnchor,
  type CommittedConstraintViolation,
  type DefinitionArtifactViolation,
  detectCommittedConstraintViolation,
  detectDefinitionArtifactViolation,
  detectExactListViolation,
  type ExactListViolation,
  extractCommittedConstraintAnchors,
} from "./definition-tool-guard";
export {
  buildGenerationIdentityContinuityCorrection,
  buildGenerationProvenanceCorrection,
  detectGenerationIdentityContinuityViolation,
  detectGenerationProvenanceViolation,
  extractCommittedIdentityAnchors,
  type GenerationIdentityContinuityViolation,
  type GenerationProvenanceViolation,
  groundGenerationIdentityContinuity,
} from "./generation-tool-guard";

const GENERATION_TOOL_NAMES = new Set([
  "generate_image",
  "generate_video",
  "create_character",
  "decompose_image",
]);
const SERVER_GENERATION_TASK_MARKER = /\[Generation task\b[^\]\r\n]*\]/i;
const VERIFIED_ACTION_MARKER = /\[Verified prior server action:[^\]\r\n]*\]/i;
const STREAMED_MARKER_PREFIXES = ["[generation task ", "[generation task]"];
const NATIVE_TOOL_MARKUP = /<function_calls>|<invoke\b|]<]minimax\[>/i;
export const MAX_AGENT_PROTOCOL_CORRECTIONS = 2;
export const MAX_REQUIRED_TOOL_CORRECTIONS = 5;
const MAX_RUN_PROTOCOL_CORRECTIONS = 5;
const ACTION_CLAIM_WITHOUT_TOOL =
  /(?:我来|我会|我将|马上|现在)(?:帮你|为你)?(?:读取|查看|检查|生成|创建|制作|添加|更新|修改|移动|删除|移除|排(?:列|成|好|版)|整理|选择|选中|画(?![面布])|写)|我(?:来|先)?(?:把|将).{0,48}(?:读取|查看|检查|追加|补充|生成|创建|添加|更新|修改|移动|删除|移除|排(?:列|成|好|版)|整理|选择|选中)|\b(?:i'll|i will|let me)\s+(?:help you\s+)?(?:read|inspect|check|generate|create|make|add|update|move|delete|remove|arrange|select|draw|write)\b/i;
const COMPLETION_CLAIM_WITHOUT_TOOL =
  /(?:已|已经)(?:成功)?(?:重新)?(?:(?:把|将).{0,24})?(?:生成|创建|添加|更新|修改|改(?:了|好|完)?|移动|删除|移除|排列|整理|选择|选中|放置|放在|完成)|\b(?:has|have|is|are)\s+been\s+(?:generated|created|added|updated|moved|deleted|removed|arranged|selected|completed)\b/i;
const TEXTUAL_TOOL_CALL =
  /(?:<tool\b[^>]*>\s*)?(?:call|调用)\s+(?:arrange_shapes|create_character|create_script|decompose_image|generate_image|generate_video|move_shape|select_shape|update_script)\b/i;
const INTERNAL_SHAPE_ID = /\bshape:[A-Za-z0-9_-]+(?:(?:\.{3}|…)[A-Za-z0-9_-]+)?/g;
const INTERNAL_CANVAS_SCHEMA_LABEL =
  /[（(]\s*(?:primaryArtifact|committedIdentity|committedConstraints|artifactIntent|generationTaskId|contentLength|shapeCount|layoutFacts|missingShapeIds)\s*[）)]|`(?:primaryArtifact|committedIdentity|committedConstraints|artifactIntent|generationTaskId|contentLength|shapeCount|layoutFacts|missingShapeIds)`/g;
const INTERNAL_POSITION =
  /[（(]?\s*(?:位置|坐标|position|coordinates?)\s*(?:为|是|[:：=]|at)?\s*(?:x\s*[:=]\s*)?-?\d+(?:\.\d+)?\s*[,，]\s*(?:y\s*[:=]\s*)?-?\d+(?:\.\d+)?\s*[）)]?/gi;
const INTERNAL_MOVE_POSITION =
  /((?:移动|挪|放置|排列))到\s*[（(]?\s*(?:x\s*[:=]\s*)?-?\d+(?:\.\d+)?\s*[,，]\s*(?:y\s*[:=]\s*)?-?\d+(?:\.\d+)?\s*[）)]?/gi;
const INTERNAL_TOOL_ERROR_LINE =
  /(?:参数|工具).{0,24}(?:格式|输入).{0,12}(?:错|错误|无效)|\b(?:invalid|malformed)\s+(?:tool\s+)?(?:input|arguments?)\b/i;
const INTERNAL_TOOL_RUNTIME_ERROR_LINE = /(?:not allowed for tool|MODEL_[A-Z_]+)/i;
const INTERNAL_TOOL_NAME =
  /\b(?:arrange_shapes|create_character|create_script|decompose_image|generate_image|generate_video|move_shape|read_canvas|select_shape|update_script)\b/g;
const INTERNAL_TOOL_NAME_TEST =
  /\b(?:arrange_shapes|create_character|create_script|decompose_image|generate_image|generate_video|move_shape|read_canvas|select_shape|update_script)\b/;
const INTERNAL_TOOL_REFERENCE = new RegExp(
  `(?:\\b(?:using|use|via|call)\\b|(?:使用|用|通过|调用))\\s*\`?${INTERNAL_TOOL_NAME.source}\`?\\s*`,
  "gi",
);
const CHINESE_BACKTICKED_INTERNAL_TOOL_NAME = new RegExp(
  `([\\u3400-\\u9fff])\\s*\`${INTERNAL_TOOL_NAME.source}\`\\s*(?=[\\u3400-\\u9fff])`,
  "gi",
);
const BACKTICKED_INTERNAL_TOOL_NAME = new RegExp(`\`${INTERNAL_TOOL_NAME.source}\``, "gi");
const AUTHORIZATION_DENIAL_AFTER_SUCCESS =
  /(?:你|用户).{0,8}(?:并没有|没有|未|并未).{0,12}(?:明确)?(?:说|要求|同意|授权|确认).{0,24}(?:移|移动|修改|改动|执行|操作|这么做|这样做)|\byou\s+(?:did not|didn't|have not|haven't)\s+(?:explicitly\s+)?(?:ask|approve|authorize|confirm)\b/i;

export type AgentProtocolViolation =
  | "UNGROUNDED_DELIVERABLE_CLAIM"
  | "SERVER_TASK_MARKER_WITHOUT_TOOL"
  | "TOOL_USE_STOP_BUT_NO_TOOLS"
  | "REQUIRED_TOOL_MISSING"
  | "ACTION_CLAIM_WITHOUT_TOOL"
  | "COMPLETION_CLAIM_WITHOUT_TOOL"
  | "SUCCESSFUL_ACTION_AUTHORIZATION_CONTRADICTION"
  | "TEXTUAL_TOOL_CALL"
  | "MALFORMED_MESSAGE_ENVELOPE";

export function getAgentProtocolCorrectionLimit(violation: AgentProtocolViolation): number {
  return violation === "REQUIRED_TOOL_MISSING"
    ? MAX_REQUIRED_TOOL_CORRECTIONS
    : MAX_AGENT_PROTOCOL_CORRECTIONS;
}

export function detectMastraProtocolViolation(
  input: Parameters<typeof detectAgentProtocolViolation>[0],
): AgentProtocolViolation | "NATIVE_TOOL_MARKUP" | null {
  const violation = detectAgentProtocolViolation(input);
  if (violation) return violation;
  return input.toolNames.length === 0 && NATIVE_TOOL_MARKUP.test(input.rawText)
    ? "NATIVE_TOOL_MARKUP"
    : null;
}

export function buildMastraProtocolProcessor(input: {
  deliverableLedger?: PackProgress[];
  inventoryRequested?: boolean;
  reviewNarration?: ReviewNarration;
  getRequiredToolName: () => string | undefined;
  getCommittedIdentityAnchors?: () => string[][];
  getCommittedConstraintAnchors?: () => CommittedConstraintAnchor[];
  hasSuccessfulToolResult?: () => boolean;
  clearRequiredTool?: (toolName: string) => void;
  preparatoryToolNames?: ReadonlySet<string>;
  trustedUserText?: string;
  getResponseLanguage?: () => AgentResponseLanguage | undefined;
  violations: string[];
}): OutputProcessor {
  return {
    id: "berryon-agent-protocol",
    processOutputStep(args) {
      const responseLanguage = input.getResponseLanguage?.();
      // Every correction restates the response language: a retry is where the model drifts most.
      const abort: typeof args.abort = (reason, options) =>
        args.abort(
          responseLanguage && reason
            ? `${reason}\n${formatResponseLanguageDirective(responseLanguage)}`
            : reason,
          options,
        );
      const toolNames = args.toolCalls?.map((tool) => tool.toolName) ?? [];
      const rejectNarration = () => {
        input.violations.push("UNGROUNDED_DELIVERABLE_CLAIM");
        abort(buildAgentProtocolCorrectionText("UNGROUNDED_DELIVERABLE_CLAIM"), {
          retry:
            args.retryCount < MAX_AGENT_PROTOCOL_CORRECTIONS &&
            input.violations.length <= MAX_RUN_PROTOCOL_CORRECTIONS,
        });
        return args.messageList;
      };
      if (
        needsInventoryCorrection(
          args.text ?? "",
          input.deliverableLedger,
          input.inventoryRequested && !toolNames.length,
        )
      )
        return rejectNarration();
      const acceptNarration = () =>
        input.deliverableLedger && input.reviewNarration
          ? needsNarrationReviewCorrection(args.text ?? "", input.reviewNarration).then((reject) =>
              reject ? rejectNarration() : args.messageList,
            )
          : args.messageList;
      const definitionViolation = detectDefinitionArtifactViolation(
        args.toolCalls,
        input.trustedUserText,
      );
      if (definitionViolation) {
        input.violations.push(definitionViolation);
        abort(buildDefinitionArtifactCorrection(definitionViolation), {
          retry:
            args.retryCount < MAX_AGENT_PROTOCOL_CORRECTIONS &&
            input.violations.length <= MAX_RUN_PROTOCOL_CORRECTIONS,
        });
        return args.messageList;
      }
      const constraintViolation = detectCommittedConstraintViolation(
        args.toolCalls,
        input.trustedUserText ?? "",
        input.getCommittedConstraintAnchors?.() ?? [],
      );
      if (constraintViolation) {
        input.violations.push(constraintViolation);
        abort(buildCommittedConstraintCorrection(constraintViolation), {
          retry:
            args.retryCount < MAX_AGENT_PROTOCOL_CORRECTIONS &&
            input.violations.length <= MAX_RUN_PROTOCOL_CORRECTIONS,
        });
        return args.messageList;
      }
      const exactListViolation = detectExactListViolation(
        args.toolCalls,
        input.trustedUserText ?? "",
      );
      if (exactListViolation) {
        input.violations.push(exactListViolation);
        abort(buildExactListCorrection(), {
          retry:
            args.retryCount < MAX_AGENT_PROTOCOL_CORRECTIONS &&
            input.violations.length <= MAX_RUN_PROTOCOL_CORRECTIONS,
        });
        return args.messageList;
      }
      const unsupportedCopy = unsupportedGenerationCopy(
        args.toolCalls,
        input.trustedUserText ?? "",
      );
      if (unsupportedCopy.length) {
        input.violations.push("UNSUPPORTED_FACTUAL_MARKER");
        abort(buildGenerationProvenanceCorrection(unsupportedCopy), {
          retry:
            args.retryCount < MAX_AGENT_PROTOCOL_CORRECTIONS &&
            input.violations.length <= MAX_RUN_PROTOCOL_CORRECTIONS,
        });
        return args.messageList;
      }
      const identityViolation = detectGenerationIdentityContinuityViolation(
        args.toolCalls,
        input.trustedUserText ?? "",
        input.getCommittedIdentityAnchors?.() ?? [],
      );
      if (identityViolation === "AMBIGUOUS_COMMITTED_IDENTITY") {
        input.violations.push(identityViolation);
        abort(buildGenerationIdentityContinuityCorrection(identityViolation), {
          retry:
            args.retryCount < MAX_AGENT_PROTOCOL_CORRECTIONS &&
            input.violations.length <= MAX_RUN_PROTOCOL_CORRECTIONS,
        });
        return args.messageList;
      }
      if (
        args.retryCount < MAX_AGENT_PROTOCOL_CORRECTIONS &&
        input.violations.length < MAX_RUN_PROTOCOL_CORRECTIONS &&
        detectResponseLanguageMismatch(args.text ?? "", responseLanguage)
      ) {
        // Only while a retry is available: a wrong-language reply beats a failed run.
        input.violations.push("RESPONSE_LANGUAGE_MISMATCH");
        abort(buildResponseLanguageCorrection(responseLanguage!), { retry: true });
        return args.messageList;
      }
      const requiredToolName = input.getRequiredToolName();
      if (
        requiredToolName &&
        requiredToolName !== "decompose_image" &&
        toolNames.length > 0 &&
        toolNames.every((toolName) => input.preparatoryToolNames?.has(toolName))
      ) {
        return acceptNarration();
      }
      const violation = detectMastraProtocolViolation({
        rawText: args.text ?? "",
        stopReason: args.finishReason ?? "other",
        toolNames,
        requiredToolName,
        hasSuccessfulToolResult: input.hasSuccessfulToolResult?.(),
      });
      if (!violation) return acceptNarration();
      input.violations.push(violation);
      const correction =
        violation === "NATIVE_TOOL_MARKUP"
          ? "[System correction: Never write tool-call XML in text. Use the native tool provided by the API, or answer normally without claiming the action happened.]"
          : buildAgentProtocolCorrectionText(violation, input.getRequiredToolName());
      const correctionLimit =
        violation === "NATIVE_TOOL_MARKUP"
          ? MAX_AGENT_PROTOCOL_CORRECTIONS
          : getAgentProtocolCorrectionLimit(violation);
      abort(correction, {
        retry:
          args.retryCount < correctionLimit &&
          input.violations.length <= MAX_RUN_PROTOCOL_CORRECTIONS,
      });
      return args.messageList;
    },
  };
}

export function detectAgentProtocolViolation(input: {
  deliverableLedger?: PackProgress[];
  inventoryRequested?: boolean;
  rawText: string;
  stopReason: string;
  toolNames: string[];
  requiredToolName?: string;
  hasSuccessfulToolResult?: boolean;
}): AgentProtocolViolation | null {
  if (
    needsInventoryCorrection(
      input.rawText,
      input.deliverableLedger,
      input.inventoryRequested && !input.toolNames.length,
    )
  )
    return "UNGROUNDED_DELIVERABLE_CLAIM";
  if (
    ["tool_use", "tool-calls", "tool_calls"].includes(input.stopReason) &&
    input.toolNames.length === 0
  ) {
    return "TOOL_USE_STOP_BUT_NO_TOOLS";
  }
  if (
    SERVER_GENERATION_TASK_MARKER.test(input.rawText) &&
    !input.toolNames.some((name) => GENERATION_TOOL_NAMES.has(name))
  ) {
    return "SERVER_TASK_MARKER_WITHOUT_TOOL";
  }
  const messageOpenCount = countOccurrences(input.rawText, "<message>");
  const messageCloseCount = countOccurrences(input.rawText, "</message>");
  if (messageOpenCount !== messageCloseCount) {
    return "MALFORMED_MESSAGE_ENVELOPE";
  }
  if (
    input.requiredToolName &&
    (!input.toolNames.includes(input.requiredToolName) ||
      (input.requiredToolName === "decompose_image" &&
        input.toolNames.some((name) => name !== "decompose_image")))
  ) {
    return "REQUIRED_TOOL_MISSING";
  }
  if (TEXTUAL_TOOL_CALL.test(input.rawText)) {
    return "TEXTUAL_TOOL_CALL";
  }
  if (
    input.toolNames.length === 0 &&
    input.hasSuccessfulToolResult &&
    hasUnnegatedCompletionClaim(input.rawText) &&
    AUTHORIZATION_DENIAL_AFTER_SUCCESS.test(input.rawText)
  ) {
    return "SUCCESSFUL_ACTION_AUTHORIZATION_CONTRADICTION";
  }
  if (input.toolNames.length === 0 && hasUnconditionalActionClaim(input.rawText)) {
    return "ACTION_CLAIM_WITHOUT_TOOL";
  }
  if (
    input.toolNames.length === 0 &&
    !input.hasSuccessfulToolResult &&
    hasUnnegatedCompletionClaim(input.rawText)
  ) {
    return "COMPLETION_CLAIM_WITHOUT_TOOL";
  }
  return null;
}

function hasUnconditionalActionClaim(text: string): boolean {
  const pattern = new RegExp(
    ACTION_CLAIM_WITHOUT_TOOL.source,
    `${ACTION_CLAIM_WITHOUT_TOOL.flags}g`,
  );
  for (const match of text.matchAll(pattern)) {
    const prefix = text.slice(Math.max(0, match.index - 96), match.index);
    if (
      /(?:选择|选定|确认|明确|告诉我).{0,48}(?:后|再|然后|就)\s*$|(?:需要|要不要|需不需要|是否需要|想不想|希望)\s*$|\b(?:if|once|after|when)\b.{0,64}$|\b(?:let me know|choose|pick|confirm)\b.{0,64}(?:and|then)\s*$/i.test(
        prefix,
      )
    ) {
      continue;
    }
    return true;
  }
  return false;
}

function hasUnnegatedCompletionClaim(text: string): boolean {
  const pattern = new RegExp(
    COMPLETION_CLAIM_WITHOUT_TOOL.source,
    `${COMPLETION_CLAIM_WITHOUT_TOOL.flags}g`,
  );
  for (const match of text.matchAll(pattern)) {
    const prefix = text.slice(Math.max(0, match.index - 32), match.index);
    if (
      /(?:不|没|未|无法|不能|不可|并未|尚未|没有).{0,16}$|\b(?:no|not|never|cannot|can't|didn't|hasn't|haven't|wasn't|weren't)\b.{0,24}$/i.test(
        prefix,
      )
    ) {
      continue;
    }
    return true;
  }
  return false;
}

function countOccurrences(text: string, marker: string): number {
  return text.split(marker).length - 1;
}

export function stripServerGenerationTaskClaims(
  text: string,
  boundary: AgentVisibleTextBoundary = {},
): string {
  const sanitized = text
    .split(/\r?\n/)
    .filter(
      (line) =>
        !SERVER_GENERATION_TASK_MARKER.test(line) &&
        !VERIFIED_ACTION_MARKER.test(line) &&
        !INTERNAL_TOOL_ERROR_LINE.test(line) &&
        !INTERNAL_TOOL_RUNTIME_ERROR_LINE.test(line),
    )
    .join("\n")
    .replace(INTERNAL_SHAPE_ID, "该元素")
    .replace(INTERNAL_CANVAS_SCHEMA_LABEL, "")
    .replace(INTERNAL_TOOL_REFERENCE, "")
    .replace(CHINESE_BACKTICKED_INTERNAL_TOOL_NAME, "$1")
    .replace(BACKTICKED_INTERNAL_TOOL_NAME, "operation")
    .replace(INTERNAL_TOOL_NAME, "该操作")
    .replace(INTERNAL_POSITION, "")
    .replace(INTERNAL_MOVE_POSITION, "$1完成")
    .trim();
  return stripKnownCanvasMetadata(sanitized, boundary);
}

export function containsInternalCanvasMetadata(text: string): boolean {
  return (
    /\bshape:[A-Za-z0-9_-]+\b/.test(text) ||
    hasMatch(INTERNAL_POSITION, text) ||
    hasMatch(INTERNAL_MOVE_POSITION, text) ||
    INTERNAL_TOOL_ERROR_LINE.test(text) ||
    INTERNAL_TOOL_RUNTIME_ERROR_LINE.test(text) ||
    INTERNAL_TOOL_NAME_TEST.test(text)
  );
}

function hasMatch(pattern: RegExp, text: string): boolean {
  pattern.lastIndex = 0;
  return pattern.test(text);
}

export function createServerClaimStreamFilter() {
  let pending = "";
  let dropping = false;

  return {
    write(text: string): string {
      let visible = "";
      for (const character of text) {
        if (dropping) {
          if (character === "\n") {
            dropping = false;
            visible += character;
          }
          continue;
        }

        pending += character;
        while (pending) {
          const normalized = pending.toLowerCase();
          if (STREAMED_MARKER_PREFIXES.includes(normalized)) {
            pending = "";
            dropping = true;
            break;
          }
          if (STREAMED_MARKER_PREFIXES.some((prefix) => prefix.startsWith(normalized))) break;
          visible += pending[0];
          pending = pending.slice(1);
        }
      }
      return visible;
    },
    flush(): string {
      const visible = dropping ? "" : pending;
      pending = "";
      dropping = false;
      return visible;
    },
  };
}

export function createServerClaimFilteringWriter(stream: {
  writeSSE: (event: { event: string; data: string }) => Promise<void>;
}) {
  const filter = createServerClaimStreamFilter();
  const flush = async () => {
    const text = filter.flush();
    if (text) {
      await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text }) });
    }
  };

  return {
    async writeSSE(event: { event: string; data: string }) {
      if (event.event === "message_delta") {
        const text = filter.write((JSON.parse(event.data) as { text: string }).text);
        if (text) {
          await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text }) });
        }
        return;
      }
      if (event.event === "text_segment_end") await flush();
      await stream.writeSSE(event);
    },
    flush,
  };
}

export function buildProtocolCorrectionContent(
  violation: AgentProtocolViolation,
  tools: Array<{ toolUseId: string }>,
  assistantContent: unknown[] = [],
): string | Array<{ type: "tool_result"; tool_use_id: string; content: string; is_error: true }> {
  const content = buildAgentProtocolCorrectionText(violation);
  const toolUseIds = new Set(tools.map((tool) => tool.toolUseId));
  for (const block of assistantContent) {
    if (!block || typeof block !== "object") continue;
    const record = block as { type?: unknown; id?: unknown };
    if (record.type === "tool_use" && typeof record.id === "string") toolUseIds.add(record.id);
  }
  if (toolUseIds.size === 0) return content;
  return Array.from(toolUseIds, (toolUseId) => ({
    type: "tool_result",
    tool_use_id: toolUseId,
    content,
    is_error: true,
  }));
}

export function buildAgentProtocolCorrectionText(
  violation: AgentProtocolViolation,
  requiredToolName?: string,
): string {
  if (violation === "UNGROUNDED_DELIVERABLE_CLAIM")
    return `[System correction: The ledger owns all pack status. Do not infer progress, alignment, or fidelity. Reply exactly <message>${progressMarker}</message> for a delivery update.]`;
  if (violation === "MALFORMED_MESSAGE_ENVELOPE") {
    return "[System correction: Your previous conversational response was missing a complete <message> envelope. Return it again with all conversational text inside balanced <message> tags. Preserve any required tool call.]";
  }
  if (violation === "ACTION_CLAIM_WITHOUT_TOOL") {
    return "[System correction: Your previous response promised an action but called no tool. Call the appropriate tool now, or explain that you cannot perform the action. Do not merely repeat the promise.]";
  }
  if (violation === "COMPLETION_CLAIM_WITHOUT_TOOL") {
    return "[System correction: Your previous response claimed an action was completed, but no tool ran in this request. Call the appropriate tool now, or state clearly that no change was made.]";
  }
  if (violation === "SUCCESSFUL_ACTION_AUTHORIZATION_CONTRADICTION") {
    return "[System correction: A mutating canvas action already succeeded for the current user request. Do not question its authorization or claim you stopped before acting. Briefly report the verified change and the constraints that remained unchanged.]";
  }
  if (violation === "TEXTUAL_TOOL_CALL") {
    return "[System correction: Your previous response wrote a tool call as plain text. Use the provider's actual tool interface now. Do not expose tool names, shape IDs, protocol tags, or arguments in conversational text.]";
  }
  if (violation === "REQUIRED_TOOL_MISSING") {
    const tool = requiredToolName ? ` "${requiredToolName}"` : "";
    const inputHints: Record<string, string> = {
      arrange_shapes:
        ' Use layout "free" and a positions array containing one {shapeId, x, y} object for every existing shape being arranged.',
      create_script:
        " Use string values for title and content; omit position unless it is a valid x/y object.",
      decompose_image:
        " Call it exactly once, by itself. Supply a grounded source reference if available, otherwise use {}. The tool handles source selection, pricing questions, and confirmation.",
      update_script:
        ' Use mode "append" and send only the new content when the user asked to preserve or append to existing text.',
    };
    const inputHint = requiredToolName ? (inputHints[requiredToolName] ?? "") : "";
    return `[System correction: The provider ignored the required tool choice. Return no prose-only answer. Call the required tool${tool} through the actual tool interface now.${inputHint}]`;
  }
  if (violation === "TOOL_USE_STOP_BUT_NO_TOOLS") {
    return "[System correction: Your previous response ended with tool_use but contained no valid tool call. Re-evaluate the original request and return either a valid tool call or a normal text response.]";
  }
  return "[System correction: Generation task IDs and statuses are server-owned. Your previous response claimed a task without calling a generation tool. Re-evaluate the original request. If generation is required, call the correct tool; otherwise answer normally. Never invent task IDs or statuses.]";
}
