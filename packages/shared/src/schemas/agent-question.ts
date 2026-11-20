import { z } from "zod";
import { agentContextSchema, MAX_AGENT_CONTEXT_SHAPES } from "./agent-context";
import { mediaReferenceSchema } from "./media-reference";

const prompt = z.string().trim().min(1).max(2000);
const option = z.string().trim().min(1).max(300);
const options = z
  .array(option)
  .min(1)
  .max(32)
  .refine((values) => new Set(values).size === values.length);
export const agentQuestionCandidateSchema = z.object({
  id: z.string().min(1).max(500),
  shapeId: z.string().min(1).max(500).optional(),
  url: mediaReferenceSchema,
  label: z.string().min(1).max(500),
});
export const agentQuestionPromptSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), prompt }),
  z.object({ kind: z.literal("single"), prompt, options }),
  z.object({ kind: z.literal("multiple"), prompt, options }),
  z.object({
    kind: z.literal("image"),
    prompt,
    candidates: z
      .array(agentQuestionCandidateSchema)
      .max(MAX_AGENT_CONTEXT_SHAPES + 64)
      .refine((items) => new Set(items.map((item) => item.id)).size === items.length),
  }),
]);
export const agentQuestionAnswerSchema = z.union([
  z.string().trim().min(1).max(4000),
  z.array(option).min(1).max(32),
]);
export const agentQuestionSchema = z.object({
  id: z.guid(),
  runId: z.guid(),
  toolCallId: z.string().min(1).max(500),
  question: agentQuestionPromptSchema,
  status: z.enum(["pending", "answered", "cancelled"]),
  answer: agentQuestionAnswerSchema.optional(),
});
export const agentQuestionReceiptSchema = z.object({
  question: agentQuestionSchema,
  assistantMessageId: z.guid(),
});
export const agentQuestionScopeSchema = z.object({
  projectId: z.guid(),
  runId: z.guid(),
  questionId: z.guid(),
});
export const agentQuestionAnswerRequestSchema = agentQuestionScopeSchema.extend({
  answer: agentQuestionAnswerSchema,
  canvasContext: agentContextSchema,
});
export type AgentQuestion = z.infer<typeof agentQuestionSchema>;
export type AgentQuestionPrompt = z.infer<typeof agentQuestionPromptSchema>;
export type AgentQuestionCandidate = z.infer<typeof agentQuestionCandidateSchema>;
export type AgentQuestionAnswer = z.infer<typeof agentQuestionAnswerSchema>;
export type AgentQuestionReceipt = z.infer<typeof agentQuestionReceiptSchema>;
export type AgentQuestionAnswerRequest = z.input<typeof agentQuestionAnswerRequestSchema>;

/** Multiple-choice receipts use presentation order regardless of click order. */
export function validateAgentQuestionAnswer(
  question: AgentQuestionPrompt,
  answer: AgentQuestionAnswer,
): AgentQuestionAnswer | null {
  switch (question.kind) {
    case "text":
      return typeof answer === "string" && answer.trim() ? answer.trim() : null;
    case "single":
      return typeof answer === "string" && question.options.includes(answer) ? answer : null;
    case "image":
      return typeof answer === "string" && question.candidates.some((item) => item.id === answer)
        ? answer
        : null;
    case "multiple": {
      if (!Array.isArray(answer) || !answer.length) return null;
      const selected = question.options.filter((choice) => answer.includes(choice));
      return selected.length === answer.length ? selected : null;
    }
  }
}
