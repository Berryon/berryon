import type { MastraCompositeStore } from "@mastra/core/storage";
import { createTool } from "@mastra/core/tools";
import {
  type AgentQuestionCandidate,
  type AgentQuestionPrompt,
  agentQuestionAnswerSchema,
  agentQuestionPromptSchema,
} from "@repo/shared";
import { z } from "zod";
import type { EmitActionContext } from "./emit-action";
import { currentImageQuestionCandidates } from "./image-edit-target";
import type { RunMastraAgentRuntimeParams } from "./mastra-runtime-types";

type QuestionExecutionState = NonNullable<RunMastraAgentRuntimeParams["questionState"]>;
export function snapshotQuestionExecutionState(
  ctx: EmitActionContext,
  pendingImageTarget?: AgentQuestionCandidate,
): QuestionExecutionState {
  const recovery = ctx.referenceRecovery;
  return {
    currentEditRequest: ctx.currentEditRequest,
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

export function buildAskUserTool(
  ctx: EmitActionContext,
  beforeSuspend?: (toolCallId: string, question: AgentQuestionPrompt) => Promise<void>,
  canAsk?: () => boolean,
) {
  return createTool({
    id: "ask_user",
    description:
      "Ask one question when the user's decision is needed to continue. Use image for choosing an edit target. The server supplies its candidates. For single or multiple choice supply distinct option labels.",
    inputSchema: z.object({
      kind: z.enum(["text", "single", "multiple", "image"]),
      prompt: z.string().min(1),
      options: z.array(z.string()).optional(),
    }),
    suspendSchema: agentQuestionPromptSchema,
    resumeSchema: agentQuestionAnswerSchema,
    execute: async ({ kind, prompt, options }, context) => {
      if (canAsk && !canAsk()) return { error: "This step is already stopping." };
      if (!context.agent) throw new Error("Question requires an agent run");
      if (context.agent.resumeData !== undefined) return { answer: context.agent.resumeData };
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
