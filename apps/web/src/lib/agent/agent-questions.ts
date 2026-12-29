import {
  type AgentQuestion,
  agentMessageSegmentSchema,
  agentQuestionReceiptSchema,
  agentQuestionScopeSchema,
  agentRunStateSchema,
  agentRunStatusSchema,
  isPaywallError,
} from "@repo/shared";
import type { Editor } from "tldraw";
import { z } from "zod";
import { env } from "@/env";
import { i18n } from "@/i18n";
import { getApiKeyCopy, getDesktopAiNeed, showApiKeyToast } from "@/lib/api-keys";
import { getCurrentUserId } from "@/lib/auth-client";
import { requestCanvasSaveAndWait } from "@/lib/canvas-events";
import { trackPaywallShown } from "@/lib/product-analytics";
import { fetchWithRequestIntegrity } from "@/lib/request-integrity";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import { parseSSEStream } from "./agent-client";
import type { AgentStreamRequest } from "./agent-sse-events";
import { buildCanvasContext } from "./serialize-shapes";

interface QuestionOwner {
  projectId: string;
  userId: string;
}

const deliveryNoticeSchema = agentQuestionScopeSchema.extend({ id: z.guid() });
const deliveryResponseSchema = z.object({
  data: z.object({
    delivery: z
      .object({
        event: z.enum(["action", "generation_clearance_required"]),
        data: z.string(),
        remainingMs: z.number().nonnegative(),
      })
      .nullable(),
  }),
});

const questionResponseSchema = agentQuestionReceiptSchema.extend({
  runStatus: agentRunStatusSchema.optional(),
  canContinue: z.boolean().optional(),
  clientDeliveries: z.array(deliveryNoticeSchema).optional(),
  message: z
    .object({
      id: z.guid(),
      role: z.literal("assistant"),
      content: z.array(agentMessageSegmentSchema),
      createdAt: z.string(),
      run: agentRunStateSchema.optional(),
    })
    .optional(),
});

export function isQuestionOwner({ projectId, userId }: QuestionOwner) {
  const store = useAgentStore.getState();
  return (
    getCurrentUserId() === userId &&
    useAIStore.getState().projectId === projectId &&
    store.activeProjectId === projectId &&
    store.activeUserId === userId
  );
}

export class AgentQuestionError extends Error {
  constructor(
    readonly status: number,
    message?: string,
  ) {
    super(message);
  }
}

async function postQuestion(
  action: "get" | "answer" | "cancel" | "continue" | "claim-delivery",
  body: object,
  signal?: AbortSignal,
) {
  const response = await fetchWithRequestIntegrity(
    `${env.VITE_API_URL}/api/agent/questions/${action}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Agent-Canvas-Action-Ack": "wait" },
      credentials: "include",
      body: JSON.stringify(body),
      signal,
    },
  );
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    const code: string | undefined = result?.error?.code;
    const need = getDesktopAiNeed(code);
    if (need) {
      showApiKeyToast(need);
      throw new AgentQuestionError(response.status, getApiKeyCopy(need).message);
    }
    if (isPaywallError(code)) {
      trackPaywallShown("insufficient_balance", { error_code: code });
      openRechargeDialog("insufficient_balance");
      throw new AgentQuestionError(
        response.status,
        i18n.t("canvas:chat.agentError.insufficientBalance"),
      );
    }
    throw new AgentQuestionError(response.status, result?.error?.message);
  }
  return response;
}

export async function refreshAgentQuestion(
  owner: QuestionOwner,
  { id: questionId, runId }: AgentQuestion,
  signal?: AbortSignal,
) {
  if (!isQuestionOwner(owner)) return;
  const { projectId } = owner;
  const response = await postQuestion("get", { projectId, runId, questionId }, signal);
  const { data } = await response.json();
  if (signal?.aborted) return;
  return applyQuestionResponse(owner, runId, questionId, data);
}

function applyQuestionResponse(
  owner: QuestionOwner,
  runId: string,
  questionId: string,
  data: unknown,
) {
  if (!isQuestionOwner(owner)) return;
  const receipt = questionResponseSchema.parse(data);
  if (receipt.question.id !== questionId || receipt.question.runId !== runId) return;
  const store = useAgentStore.getState();
  const { message, runStatus } = receipt;
  if (message?.id === receipt.assistantMessageId && runStatus) {
    store.appendNewerMessages(
      owner.projectId,
      [{ ...message, run: { ...message.run, runId, status: runStatus } }],
      owner.userId,
    );
  } else {
    store.applyQuestion(owner.projectId, receipt);
  }
  return receipt;
}

export function answerAgentQuestion(
  owner: QuestionOwner,
  editor: Editor,
  question: AgentQuestion,
  answer: string | string[],
) {
  return streamQuestion(owner, editor, question, { action: "answer", answer });
}

export function continueAgentQuestion(
  owner: QuestionOwner,
  editor: Editor,
  question: AgentQuestion,
) {
  return streamQuestion(owner, editor, question, { action: "continue" });
}

async function streamQuestion(
  owner: QuestionOwner,
  editor: Editor,
  question: AgentQuestion,
  request: { action: "answer"; answer: string | string[] } | { action: "continue" },
) {
  if (!isQuestionOwner(owner)) return;
  const { projectId, userId } = owner;
  const { id: questionId, runId } = question;
  const requestId = crypto.randomUUID();
  const controller = new AbortController();
  const signal = controller.signal;
  const scope = { projectId, runId, questionId };
  const store = useAgentStore.getState();
  if (store.editorRef !== editor) return;
  const expectedStatus = request.action === "answer" ? "pending" : "answered";
  if (
    !store.beginQuestionResume(projectId, runId, questionId, requestId, controller, expectedStatus)
  )
    return;
  const isCurrent = () =>
    !signal.aborted &&
    isQuestionOwner(owner) &&
    store.isActiveRequest(projectId, requestId) &&
    useAgentStore.getState().editorRef === editor;
  const claimed = new Set<string>();
  const claimDelivery: NonNullable<AgentStreamRequest["claimDelivery"]> = async (notice) => {
    const { data } = deliveryNoticeSchema.safeParse(notice);
    if (
      !data ||
      !isCurrent() ||
      data.projectId !== projectId ||
      data.runId !== runId ||
      data.questionId !== questionId ||
      claimed.has(data.id)
    )
      return null;
    const payload = { ...data, claimId: crypto.randomUUID() };
    const claim = async () => {
      const startedAt = performance.now();
      const response = await postQuestion("claim-delivery", payload, signal);
      const delivery = deliveryResponseSchema.parse(await response.json()).data.delivery;
      return delivery && { ...delivery, expiresAt: startedAt + delivery.remainingMs };
    };
    const delivery = await claim().catch((error) => {
      if (!isCurrent() || (error instanceof AgentQuestionError && error.status < 500)) throw error;
      return claim();
    });
    claimed.add(data.id);
    return isCurrent() ? delivery : null;
  };
  try {
    if (request.action === "answer" && question.question.kind === "image") {
      await requestCanvasSaveAndWait(undefined, true);
    }
    if (!isCurrent()) return;
    const body =
      request.action === "answer"
        ? { ...scope, answer: request.answer, canvasContext: buildCanvasContext(editor) }
        : scope;
    const response = await postQuestion(request.action, body, signal);
    if (!isCurrent()) return;
    if (response.headers.get("Content-Type")?.includes("application/json")) {
      const { data } = await response.json();
      if (isCurrent()) {
        store.finishRequest(requestId, true);
        applyQuestionResponse(owner, runId, questionId, data);
      }
      return;
    }
    if (!response.body) throw new Error("Agent did not return a continuation stream");
    await parseSSEStream(response.body, signal, editor, {
      projectId,
      requestId,
      userId,
      runId,
      claimDelivery,
    });
    const message = useAgentStore
      .getState()
      .chatHistory.find((item) => item.requestId === requestId);
    if (
      request.action === "answer" &&
      isCurrent() &&
      message?.segments.some(
        (segment) =>
          segment.type === "question" &&
          segment.question.id === questionId &&
          segment.question.status === "pending",
      )
    )
      throw new Error("Agent did not acknowledge the answer");
  } finally {
    controller.abort();
    store.finishRequest(requestId, true);
  }
}

export async function cancelAgentQuestion(
  owner: QuestionOwner,
  { id: questionId, runId }: AgentQuestion,
) {
  if (!isQuestionOwner(owner)) return;
  const { projectId } = owner;
  const response = await postQuestion("cancel", { projectId, runId, questionId });
  const { data } = await response.json();
  applyQuestionResponse(owner, runId, questionId, data);
}
