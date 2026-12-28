import type { OutputProcessor } from "@mastra/core/processors";
import type { MastraCompositeStore } from "@mastra/core/storage";
import { createTool, type ToolHooks } from "@mastra/core/tools";
import {
  type AgentQuestionCandidate,
  type AgentQuestionPrompt,
  agentQuestionAnswerSchema,
  agentQuestionPromptSchema,
} from "@repo/shared";
import { z } from "zod";
import { briaDecompositionInformation } from "./decompose-intent";
import type { EmitActionContext } from "./emit-action";
import { currentImageQuestionCandidates } from "./image-edit-target";
import type { RunMastraAgentRuntimeParams } from "./mastra-runtime-types";
import type { ProcessorRetryTracker } from "./processor-retry-tracker";
import {
  MAX_AGENT_PROTOCOL_CORRECTIONS,
  MAX_RUN_PROTOCOL_CORRECTIONS,
  withResponseLanguage,
} from "./protocol-guard";
import {
  type AgentResponseLanguage,
  formatResponseLanguageDirective,
  languageRequestedInAnswer,
} from "./response-language";

type QuestionExecutionState = NonNullable<RunMastraAgentRuntimeParams["questionState"]>;
export function snapshotQuestionExecutionState(
  ctx: EmitActionContext,
  pendingImageTarget?: AgentQuestionCandidate,
): QuestionExecutionState {
  const recovery = ctx.referenceRecovery;
  return {
    currentEditRequest: ctx.currentEditRequest,
    confirmedBriaChoice: ctx.confirmedBriaChoice,
    confirmedBriaSourceTaskId: ctx.confirmedBriaSourceTaskId,
    confirmedDecompositionMode: ctx.confirmedDecompositionMode,
    pendingImageTarget,
    referenceRecovery: recovery
      ? {
          ...recovery,
          knownResources: [...recovery.knownResources],
          supportingResources: recovery.supportingResources
            ? [...recovery.supportingResources]
            : undefined,
        }
      : undefined,
    searchAttempts: ctx.webSearchBudget?.attempts,
    fetchAttempts: ctx.webFetchBudget?.attempts,
    fetchedUrls: Array.from(ctx.webFetchBudget?.urls ?? []),
  };
}
export function restoreQuestionExecutionState(questionState?: QuestionExecutionState) {
  return {
    webSearchBudget: { attempts: questionState?.searchAttempts ?? 0 },
    webFetchBudget: {
      attempts: questionState?.fetchAttempts ?? 0,
      urls: new Set(questionState?.fetchedUrls),
    },
    currentEditRequest: questionState?.currentEditRequest,
    confirmedBriaChoice: questionState?.confirmedBriaChoice,
    confirmedBriaSourceTaskId: questionState?.confirmedBriaSourceTaskId,
    confirmedDecompositionMode: questionState?.confirmedDecompositionMode,
    referenceRecovery: questionState?.referenceRecovery
      ? {
          ...questionState.referenceRecovery,
          knownResources: new Set(questionState.referenceRecovery.knownResources),
          supportingResources: questionState.referenceRecovery.supportingResources
            ? new Set(questionState.referenceRecovery.supportingResources)
            : undefined,
        }
      : undefined,
  };
}

const askUserInputSchema = z.object({
  kind: z.enum(["text", "single", "multiple", "image"]),
  prompt: z.string().min(1),
  options: z.array(z.string()).optional(),
});

export function buildAskUserTool(
  ctx: EmitActionContext,
  beforeSuspend?: (toolCallId: string, question: AgentQuestionPrompt) => Promise<void>,
  canAsk?: () => boolean,
  finishWithMessage?: (message: string) => void,
) {
  return createTool({
    id: "ask_user",
    description:
      "Use a separate call with its own prompt and options for each decision. You may call ask_user several times in one step for independent questions. Wait for the answers before calling an action with the chosen inputs. Use image for choosing between files. Use text for an open question about which object inside a known image to edit. The server supplies its candidates. For single or multiple choice supply distinct option labels.",
    inputSchema: askUserInputSchema,
    suspendSchema: agentQuestionPromptSchema,
    resumeSchema: agentQuestionAnswerSchema,
    execute: async ({ kind, prompt, options }, context) => {
      if (canAsk && !canAsk()) return { error: "This step is already stopping." };
      if (!context.agent) throw new Error("Question requires an agent run");
      if (context.agent.resumeData !== undefined) {
        if (ctx.confirmedBriaChoice === "keep")
          finishWithMessage?.(briaDecompositionInformation(ctx));
        const language =
          kind === "text" ? languageRequestedInAnswer(context.agent.resumeData) : null;
        return {
          answer: context.agent.resumeData,
          ...(language ? { guidance: formatResponseLanguageDirective(language) } : {}),
        };
      }
      let question: AgentQuestionPrompt;
      if (kind === "image") {
        const candidates = await currentImageQuestionCandidates(ctx);
        if (!candidates.length)
          return { error: "No accessible image candidates. Ask for the missing image." };
        question = { kind, prompt, candidates };
      } else if (kind === "text") {
        question = { kind, prompt };
      } else {
        question = { kind, prompt, options: options ?? [] };
      }
      const validated = agentQuestionPromptSchema.parse(question);
      await beforeSuspend?.(context.agent.toolCallId, validated);
      await context.agent.suspend(validated);
    },
  });
}

const snapshotQuestionSchema = z.object({
  toolCallId: z.string(),
  toolCallSuspended: agentQuestionPromptSchema,
});

export async function readMastraQuestionCheckpoint(storage: MastraCompositeStore, runId: string) {
  const workflows = await storage.getStore("workflows");
  if (!workflows) throw new Error("Mastra workflow storage is unavailable");
  // Both the outer loop and its nested tool execution are needed by resumeStream.
  const [outer, inner] = await Promise.all(
    ["agentic-loop", "executionWorkflow"].map((workflowName) =>
      workflows.loadWorkflowSnapshot({ workflowName, runId }),
    ),
  );
  if (outer?.status !== "suspended" || inner?.status !== "suspended") return null;
  const outerStep = outer.context.executionWorkflow;
  if (outerStep?.status !== "suspended") return null;
  const parsed = snapshotQuestionSchema.safeParse(outerStep.suspendPayload);
  if (!parsed.success) return null;
  const { toolCallId, toolCallSuspended: question } = parsed.data;
  if (
    !Object.hasOwn(outer.resumeLabels ?? {}, toolCallId) ||
    !Object.hasOwn(inner.resumeLabels ?? {}, toolCallId)
  )
    return null;
  return { toolCallId, question };
}

/** Read only for checkpoints written before Berryon stored the current question-step flag. */
export async function checkpointContainsAskUser(storage: MastraCompositeStore, runId: string) {
  const workflows = await storage.getStore("workflows");
  const snapshot = await workflows?.loadWorkflowSnapshot({ workflowName: "agentic-loop", runId });
  const execution = snapshot?.context.executionWorkflow;
  if (execution?.status !== "suspended") return true;
  const buffered = z
    .object({
      __streamState: z.object({
        bufferedByStep: z.object({
          toolCalls: z.array(z.object({ payload: z.object({ toolName: z.string() }) })),
        }),
      }),
    })
    .safeParse(execution.suspendPayload);
  return (
    !buffered.success ||
    buffered.data.__streamState.bufferedByStep.toolCalls.some(
      (c) => c.payload.toolName === "ask_user",
    )
  );
}

/** Only count a prompt consisting entirely of consecutive numbered questions. */
function numberedQuestionCount(prompt: string) {
  const text = prompt.trim().normalize("NFKC");
  const markers = [...text.matchAll(/(?:^|\s|(?<=\?))([1-9]\d*)[.)、](?!\d)\s*/gu)];
  if (markers.length < 2 || markers[0].index !== 0) return 0;
  const allQuestions = markers.every((marker, index) => {
    const item = text.slice(marker.index + marker[0].length, markers[index + 1]?.index).trim();
    return Number(marker[1]) === index + 1 && /^[^?]+\?$/u.test(item);
  });
  return allQuestions ? markers.length : 0;
}

export type AskUserBatchViolation =
  | "ASK_USER_INCOMPLETE"
  | "ASK_USER_DUPLICATE_ID"
  | "ASK_USER_BATCH_INVALID"
  | "ASK_USER_MULTI_PROMPT";

export function guardQuestionStep(
  protocol: OutputProcessor,
  state: { questionStep: boolean },
  tracker?: ProcessorRetryTracker,
  getResponseLanguage?: () => AgentResponseLanguage | undefined,
) {
  let minimumQuestionCalls = 0;
  const startedQuestions: string[] = [];
  // Re-plan every sibling tool with the answers, including external searches that spend a budget.
  const shouldDefer = (toolName: string) => state.questionStep && toolName !== "ask_user";
  const processor: OutputProcessor = {
    ...protocol,
    async processOutputStream(args) {
      const { part } = args;
      if (part.type === "tool-call-input-streaming-start" && part.payload.toolName === "ask_user") {
        startedQuestions.push(part.payload.toolCallId);
      }
      return protocol.processOutputStream ? protocol.processOutputStream(args) : part;
    },
    processOutputStep(args) {
      const calls = args.toolCalls ?? [];
      const questions = calls.filter((call) => call.toolName === "ask_user");
      const started = startedQuestions.splice(0);
      state.questionStep = questions.length > 0 || started.length > 0;
      // Mastra omits unfinished streamed calls from the completed step's toolCalls.
      const completed = new Set(questions.map((call) => call.toolCallId));
      const incomplete = started.some((id) => !completed.has(id));
      const duplicateId =
        state.questionStep &&
        (new Set(started).size !== started.length ||
          new Set(calls.map((call) => call.toolCallId)).size !== calls.length);
      let invalid = false;
      let additionalQuestions = 0;
      for (const call of questions) {
        const input = askUserInputSchema.safeParse(call.args);
        if (
          !call.toolCallId ||
          !input.success ||
          !agentQuestionPromptSchema.safeParse({ ...input.data, candidates: [] }).success
        ) {
          invalid = true;
          continue;
        }
        additionalQuestions += Math.max(0, numberedQuestionCount(input.data.prompt) - 1);
      }
      if (additionalQuestions) {
        minimumQuestionCalls = Math.max(
          minimumQuestionCalls,
          questions.length + additionalQuestions,
        );
      }
      if (incomplete || duplicateId || invalid || questions.length < minimumQuestionCalls) {
        minimumQuestionCalls = Math.max(1, minimumQuestionCalls);
        const code: AskUserBatchViolation = incomplete
          ? "ASK_USER_INCOMPLETE"
          : duplicateId
            ? "ASK_USER_DUPLICATE_ID"
            : invalid
              ? "ASK_USER_BATCH_INVALID"
              : "ASK_USER_MULTI_PROMPT";
        tracker?.record("question", code);
        const withinRunBudget = tracker ? tracker.totalCount <= MAX_RUN_PROTOCOL_CORRECTIONS : true;
        args.abort(
          withResponseLanguage(
            `Reissue every outstanding decision in its own ask_user call in this step (at least ${minimumQuestionCalls} calls). Use distinct IDs, one prompt per call, a kind, and distinct options for each selection question. Wait for answers before requesting any action.`,
            getResponseLanguage?.(),
          ),
          { retry: args.retryCount < MAX_AGENT_PROTOCOL_CORRECTIONS && withinRunBudget },
        );
        return args.messageList;
      }
      minimumQuestionCalls = 0;
      // Apply ordinary action validation only to calls that can actually execute in this step.
      return (
        protocol.processOutputStep?.({
          ...args,
          toolCalls: calls.filter((c) => !shouldDefer(c.toolName)),
        }) ?? args.messageList
      );
    },
  };
  const hooks: ToolHooks = {
    beforeToolCall({ toolName }) {
      if (shouldDefer(toolName))
        return {
          proceed: false,
          output:
            "Not executed. Use the user's question answers to issue a fresh action in the next model step.",
        };
    },
  };
  return { processor, hooks };
}
