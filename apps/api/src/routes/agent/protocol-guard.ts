import type { OutputProcessor } from "@mastra/core/processors";
import {
  type AgentVisibleTextBoundary,
  metadataPlaceholders,
  stripKnownCanvasMetadata,
} from "./agent-visible-text";
import {
  type CommittedConstraintAnchor,
  type DocumentReviewReceipts,
  type DocumentViolation,
  documentCorrection,
  requiresDesignReview,
} from "./definition-tool-guard";
import {
  needsInventoryCorrection,
  type PackProgress,
  progressMarker,
} from "./deliverables/progress";
import {
  type ActionEvidence,
  GENERATION_TOOL_NAMES,
  type ReviewCall,
  type ReviewOutput,
  ReviewToolHistory,
  reviewStep,
} from "./output-review";
import type { ProcessorRetryTracker } from "./processor-retry-tracker";
import {
  type AgentResponseLanguage,
  buildResponseLanguageCorrection,
  formatResponseLanguageDirective,
} from "./response-language";

export { extractCommittedConstraintAnchors } from "./definition-tool-guard";

const SERVER_GENERATION_TASK_MARKER = /\[Generation task\b[^\]\r\n]*\]/i;
const VERIFIED_ACTION_MARKER = /\[Verified prior server action:[^\]\r\n]*\]/i;
const STREAMED_MARKER_PREFIXES = ["[generation task ", "[generation task]"];
const NATIVE_TOOL_MARKUP = /<function_calls>|<invoke\b|]<]minimax\[>/i;
export const MAX_AGENT_PROTOCOL_CORRECTIONS = 2;
export const MAX_REQUIRED_TOOL_CORRECTIONS = 5;
export const MAX_RUN_PROTOCOL_CORRECTIONS = 5;
const TEXTUAL_TOOL_CALL = /<tool(?:\s[^>]*)?>/i;
const INTERNAL_SHAPE_ID = /\bshape:[A-Za-z0-9_-]+(?:(?:\.{3}|…)[A-Za-z0-9_-]+)?/g;
const CANVAS_SCHEMA_LABELS =
  "primaryArtifact|committedIdentity|committedConstraints|artifactIntent|generationTaskId|contentLength|shapeCount|layoutFacts|missingShapeIds";
export const CANVAS_SCHEMA_LABEL_TEST = new RegExp(`\\b(?:${CANVAS_SCHEMA_LABELS})\\b`);
const INTERNAL_CANVAS_SCHEMA_LABEL = new RegExp(
  `[（(]\\s*(?:${CANVAS_SCHEMA_LABELS})\\s*[）)]|\`(?:${CANVAS_SCHEMA_LABELS})\``,
  "g",
);
const INTERNAL_POSITION =
  /[（(]?\s*(?:位置|坐标|position|coordinates?)\s*(?:为|是|[:：=]|at)?\s*(?:x\s*[:=]\s*)?-?\d+(?:\.\d+)?\s*[,，]\s*(?:y\s*[:=]\s*)?-?\d+(?:\.\d+)?\s*[）)]?/gi;
const INTERNAL_MOVE_POSITION =
  /((?:移动|挪|放置|排列))到\s*[（(]?\s*(?:x\s*[:=]\s*)?-?\d+(?:\.\d+)?\s*[,，]\s*(?:y\s*[:=]\s*)?-?\d+(?:\.\d+)?\s*[）)]?/gi;
const INTERNAL_TOOL_ERROR_LINE =
  /(?:参数|工具).{0,24}(?:格式|输入).{0,12}(?:错|错误|无效)|\b(?:invalid|malformed)\s+(?:tool\s+)?(?:input|arguments?)\b/i;
const INTERNAL_TOOL_RUNTIME_ERROR_LINE = /(?:not allowed for tool|MODEL_[A-Z_]+)/i;
const INTERNAL_TOOL_NAME =
  /\b(?:arrange_shapes|create_character|create_script|decompose_image|edit_film|edit_flow|edit_media|request_film_audio|generate_image|generate_video|inspect_media|list_models|move_shape|read_canvas|read_flow|run_nodes|search_tools|select_shape|update_script)\b/g;
const INTERNAL_TOOL_NAME_TEST =
  /\b(?:arrange_shapes|create_character|create_script|decompose_image|edit_film|edit_flow|edit_media|request_film_audio|generate_image|generate_video|inspect_media|list_models|move_shape|read_canvas|read_flow|run_nodes|search_tools|select_shape|update_script)\b/;
const INTERNAL_TOOL_REFERENCE = new RegExp(
  `(?:\\b(?:using|use|via|call)\\b|(?:使用|用|通过|调用))\\s*\`?${INTERNAL_TOOL_NAME.source}\`?\\s*`,
  "gi",
);
const CHINESE_BACKTICKED_INTERNAL_TOOL_NAME = new RegExp(
  `([\\u3400-\\u9fff])\\s*\`${INTERNAL_TOOL_NAME.source}\`\\s*(?=[\\u3400-\\u9fff])`,
  "gi",
);
const BACKTICKED_INTERNAL_TOOL_NAME = new RegExp(`\`${INTERNAL_TOOL_NAME.source}\``, "gi");
export type AgentProtocolViolation =
  | DocumentViolation
  | "RESPONSE_LANGUAGE_MISMATCH"
  | "OUTPUT_REVIEW_UNAVAILABLE"
  | "UNVERIFIED_TASK_STATE"
  | "UNGROUNDED_DELIVERABLE_CLAIM"
  | "SERVER_TASK_MARKER_WITHOUT_TOOL"
  | "TOOL_USE_STOP_BUT_NO_TOOLS"
  | "REQUIRED_TOOL_MISSING"
  | "ACTION_CLAIM_WITHOUT_TOOL"
  | "COMPLETION_CLAIM_WITHOUT_TOOL"
  | "SUCCESSFUL_ACTION_DENIED"
  | "TEXTUAL_TOOL_CALL"
  | "MALFORMED_MESSAGE_ENVELOPE";

// Corrections about how a step was produced, not about anything its text asserts.
const TEXT_SAFE_CORRECTIONS = new Set([
  "TOOL_USE_STOP_BUT_NO_TOOLS",
  "ACTION_CLAIM_WITHOUT_TOOL",
  "IMAGE_OUTPUT_COUNT_MISMATCH",
  "RESPONSE_LANGUAGE_MISMATCH",
]);

/**
 * After the correction budget is spent, a final text-only reply is still worth showing
 * when no correction disputed what it says. A step with tool calls, a required tool,
 * or text that fails the structural checks is never shown.
 */
export function canDeliverTextAfterExhaustedCorrections(input: {
  text: string;
  toolCallCount: number;
  corrections: string[];
  requiredToolName?: string;
  deliverableLedger?: PackProgress[];
}): boolean {
  return (
    input.toolCallCount === 0 &&
    !input.requiredToolName &&
    input.text.trim().length > 0 &&
    input.corrections.length > 0 &&
    input.corrections.every((code) => TEXT_SAFE_CORRECTIONS.has(code)) &&
    detectMastraProtocolViolation({
      deliverableLedger: input.deliverableLedger,
      rawText: input.text,
      stopReason: "stop",
      toolNames: [],
    }) === null
  );
}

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
  reviewOutput?: ReviewOutput;
  onRejectedProposal?: (names: string[]) => void;
  replaceImageNarration?: (callId: string) => boolean;
  onReviewUnavailable?: (calls: ReviewCall[]) => void;
  toolHistory?: ReviewToolHistory;
  getEvidence?: () => ActionEvidence[];
  documentReceipts?: DocumentReviewReceipts;
  getRequiredToolName: () => string | undefined;
  getCommittedConstraintAnchors?: () => CommittedConstraintAnchor[];
  clearRequiredTool?: (toolName: string) => void;
  preparatoryToolNames?: ReadonlySet<string>;
  trustedUserText?: string;
  getCurrentRequest?: () => string;
  getResponseLanguage?: () => AgentResponseLanguage | undefined;
  violations: string[];
  tracker?: ProcessorRetryTracker;
}): OutputProcessor {
  const history = input.toolHistory ?? new ReviewToolHistory();
  return {
    id: "berryon-agent-protocol",
    processOutputStep(args) {
      const responseLanguage = input.getResponseLanguage?.();
      // Every correction restates the response language: a retry is where the model drifts most.
      const abort: typeof args.abort = (reason, options) =>
        args.abort(reason && withResponseLanguage(reason, responseLanguage), options);
      const toolNames = args.toolCalls?.map((tool) => tool.toolName) ?? [];
      const recordViolation = (code: string) => {
        if (code !== "OUTPUT_REVIEW_UNAVAILABLE" && toolNames.length)
          input.onRejectedProposal?.(toolNames);
        input.violations.push(code);
        input.tracker?.record("protocol", code);
      };
      const runCorrectionCount = () => input.tracker?.totalCount ?? input.violations.length;
      const canRetryWithinLimit = (limit = MAX_AGENT_PROTOCOL_CORRECTIONS) =>
        args.retryCount < limit && runCorrectionCount() <= MAX_RUN_PROTOCOL_CORRECTIONS;
      const priorTools = history.scope;
      for (const call of args.toolCalls ?? []) history.record(call.toolName, call.args);
      const rejectNarration = () => {
        recordViolation("UNGROUNDED_DELIVERABLE_CLAIM");
        abort(buildAgentProtocolCorrectionText("UNGROUNDED_DELIVERABLE_CLAIM"), {
          retry: canRetryWithinLimit(),
        });
        return args.messageList;
      };
      if (needsInventoryCorrection(args.text ?? "", input.deliverableLedger))
        return rejectNarration();
      const reviewCandidate = () => {
        if (!input.reviewOutput) return args.messageList;
        const calls = args.toolCalls ?? [];
        const constraints = input.getCommittedConstraintAnchors?.() ?? [];
        return reviewStep(
          {
            reply: args.text ?? "",
            calls,
            priorTools,
            evidence: input.getEvidence?.() ?? [],
            ledgerAvailable: Boolean(input.deliverableLedger),
            language: responseLanguage,
            userMessage: input.getCurrentRequest?.() ?? input.trustedUserText ?? "",
            previousUserContext: calls.length ? input.trustedUserText?.slice(-4096) : undefined,
            constraints,
          },
          input.reviewOutput,
          input.replaceImageNarration,
        ).then((code) => {
          // Language alone never exhausts the run or suppresses a valid tool.
          if (
            code &&
            !(
              code === "RESPONSE_LANGUAGE_MISMATCH" &&
              (args.retryCount >= MAX_AGENT_PROTOCOL_CORRECTIONS ||
                runCorrectionCount() >= MAX_RUN_PROTOCOL_CORRECTIONS)
            )
          ) {
            recordViolation(code);
            if (code === "OUTPUT_REVIEW_UNAVAILABLE") input.onReviewUnavailable?.(calls);
            abort(buildAgentProtocolCorrectionText(code, undefined, responseLanguage), {
              retry: code !== "OUTPUT_REVIEW_UNAVAILABLE" && canRetryWithinLimit(),
            });
          } else {
            input.documentReceipts?.record(
              calls.filter((call) => requiresDesignReview(call.toolName, constraints)),
              constraints,
            );
          }
          return args.messageList;
        });
      };
      const requiredToolName = input.getRequiredToolName();
      if (
        requiredToolName &&
        requiredToolName !== "decompose_image" &&
        toolNames.length > 0 &&
        toolNames.every((toolName) => input.preparatoryToolNames?.has(toolName))
      ) {
        return reviewCandidate();
      }
      const violation = detectMastraProtocolViolation({
        rawText: args.text ?? "",
        stopReason: args.finishReason ?? "other",
        toolNames,
        requiredToolName,
      });
      if (!violation) return reviewCandidate();
      recordViolation(violation);
      const correction =
        violation === "NATIVE_TOOL_MARKUP"
          ? "[System correction: Never write tool-call XML in text. Use the native tool provided by the API, or answer normally without claiming the action happened.]"
          : buildAgentProtocolCorrectionText(violation, input.getRequiredToolName());
      const correctionLimit =
        violation === "NATIVE_TOOL_MARKUP"
          ? MAX_AGENT_PROTOCOL_CORRECTIONS
          : getAgentProtocolCorrectionLimit(violation);
      abort(correction, {
        retry: canRetryWithinLimit(correctionLimit),
      });
      return args.messageList;
    },
  };
}

export function detectAgentProtocolViolation(input: {
  deliverableLedger?: PackProgress[];
  rawText: string;
  stopReason: string;
  toolNames: string[];
  requiredToolName?: string;
}): AgentProtocolViolation | null {
  if (needsInventoryCorrection(input.rawText, input.deliverableLedger))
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
  let insideMessage = false;
  for (const [tag] of input.rawText.matchAll(/<\/?message>/g)) {
    const opening = tag === "<message>";
    if (opening === insideMessage) return "MALFORMED_MESSAGE_ENVELOPE";
    insideMessage = opening;
  }
  if (insideMessage) return "MALFORMED_MESSAGE_ENVELOPE";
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
  return null;
}

export function stripServerGenerationTaskClaims(
  text: string,
  boundary: AgentVisibleTextBoundary = {},
): string {
  const placeholders = metadataPlaceholders(text);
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
    .replace(INTERNAL_SHAPE_ID, placeholders.element)
    .replace(INTERNAL_CANVAS_SCHEMA_LABEL, "")
    .replace(INTERNAL_TOOL_REFERENCE, "")
    .replace(CHINESE_BACKTICKED_INTERNAL_TOOL_NAME, "$1")
    .replace(BACKTICKED_INTERNAL_TOOL_NAME, "operation")
    .replace(INTERNAL_TOOL_NAME, placeholders.action)
    .replace(INTERNAL_POSITION, "")
    .replace(INTERNAL_MOVE_POSITION, "$1完成")
    .trim();
  return stripKnownCanvasMetadata(sanitized, boundary, placeholders);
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

export function withResponseLanguage(text: string, language?: AgentResponseLanguage): string {
  return language ? `${text}\n${formatResponseLanguageDirective(language)}` : text;
}

export function buildAgentProtocolCorrectionText(
  violation: AgentProtocolViolation,
  requiredToolName?: string,
  responseLanguage?: AgentResponseLanguage,
): string {
  if (violation === "UNVERIFIED_TASK_STATE")
    return "Report only task status and charge amounts supported by the matching server receipt. Omit any unverified status or amount.";
  if (violation === "OUTPUT_REVIEW_UNAVAILABLE")
    return "The output could not be verified. Retry the step using the current tool and task records.";
  if (violation === "RESPONSE_LANGUAGE_MISMATCH")
    return responseLanguage
      ? buildResponseLanguageCorrection(responseLanguage)
      : "Rewrite the conversational reply in the requested response language.";
  if (violation === "UNGROUNDED_DELIVERABLE_CLAIM")
    return `[System correction: The ledger owns all pack status. Do not infer progress, alignment, or fidelity. Reply exactly <message>${progressMarker}</message> for a delivery update.]`;
  if (violation === "MALFORMED_MESSAGE_ENVELOPE") {
    return "[System correction: Your previous conversational response was missing a complete <message> envelope. Return it again with all conversational text inside balanced <message> tags. Preserve any required tool call.]";
  }
  if (violation === "ACTION_CLAIM_WITHOUT_TOOL") {
    return "[System correction: Your previous response promised an action but called no tool. Call the appropriate tool now, or explain that you cannot perform the action. Do not merely repeat the promise.]";
  }
  if (violation === "COMPLETION_CLAIM_WITHOUT_TOOL") {
    return "[System correction: Your previous response claimed an action was completed, without a matching successful result. Report the recorded status. Never repeat a submitted action to justify a claim.]";
  }
  if (violation === "SUCCESSFUL_ACTION_DENIED") {
    return "[System correction: The matching operation already succeeded. Report its verified outcome without inferring permission.]";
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
  if (violation !== "SERVER_TASK_MARKER_WITHOUT_TOOL") return documentCorrection(violation);
  return "[System correction: Generation task IDs and statuses are server-owned. Your previous response claimed a task without calling a generation tool. Re-evaluate the original request. If generation is required, call the correct tool; otherwise answer normally. Never invent task IDs or statuses.]";
}
