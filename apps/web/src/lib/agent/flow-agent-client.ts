import type { FlowAgentChatRequest, FlowAgentRunReport } from "@repo/shared";
import { isPaywallError } from "@repo/shared";
import { env } from "@/env";
import { i18n } from "@/i18n";
import { getApiKeyNeed } from "@/lib/api-keys";
import { trackPaywallShown } from "@/lib/product-analytics";
import { fetchWithRequestIntegrity } from "@/lib/request-integrity";
import { useAgentStore } from "@/stores/use-agent-store";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import { postCanvasActionAck } from "./agent-action-ack";
import { type FlowAgentHost, processSSEEvent, readAgentEventFrames } from "./agent-sse-events";
import {
  clearAgentSubmission,
  createAgentSubmissionFingerprint,
  getAgentSubmissionId,
} from "./agent-submission";

export class FlowAgentRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "FlowAgentRequestError";
  }
}

export interface SendFlowAgentMessageInput {
  userId: string;
  message: string | FlowAgentRunReport | { continueRunId: string };
  graph: FlowAgentChatRequest["graph"];
  host: FlowAgentHost;
}

export async function sendFlowAgentMessage({
  userId,
  message,
  graph,
  host,
}: SendFlowAgentMessageInput): Promise<"finished" | "duplicate"> {
  const { projectId } = host;
  const store = useAgentStore.getState();
  const continuation = typeof message !== "string" && "continueRunId" in message;
  const isReport = typeof message !== "string";
  const fingerprint = isReport
    ? JSON.stringify(message)
    : createAgentSubmissionFingerprint({ content: [{ type: "text", content: message }] });
  const requestId = crypto.randomUUID();
  const controller = new AbortController();
  store.beginRequest(projectId, requestId, controller);
  const userMessageId = continuation
    ? null
    : store.addMessageSegments("user", [isReport ? message : { type: "text", content: message }]);
  const assistantMessageId = store.addMessage("assistant", "");
  let accepted = false;
  const isActive = () => store.isActiveRequest(projectId, requestId);
  try {
    const body: FlowAgentChatRequest = {
      projectId,
      clientSubmissionId: getAgentSubmissionId(projectId, fingerprint),
      ...(continuation ? message : isReport ? { runReport: message } : { message }),
      graph,
      uiLocale: i18n.resolvedLanguage ?? i18n.language,
    };
    const response = await fetchWithRequestIntegrity(`${env.VITE_API_URL}/api/agent/flow/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      signal: controller.signal,
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const failure = (await response.json().catch(() => null)) as {
        error?: { message?: string; code?: string };
      } | null;
      const code = failure?.error?.code;
      if (response.status >= 400 && response.status < 500 && response.status !== 408)
        clearAgentSubmission(projectId);
      if (!getApiKeyNeed(code) && isPaywallError(code)) {
        trackPaywallShown("insufficient_balance", { error_code: code });
        openRechargeDialog("insufficient_balance");
      }
      throw new FlowAgentRequestError(
        failure?.error?.message ?? `HTTP ${response.status}`,
        response.status,
        code,
      );
    }
    if (response.headers.get("Content-Type")?.includes("application/json")) {
      clearAgentSubmission(projectId);
      if (isActive()) {
        if (userMessageId) store.removeMessage(userMessageId);
        store.removeMessage(assistantMessageId);
      }
      return "duplicate";
    }
    if (!response.body) throw new FlowAgentRequestError("Empty response", response.status);
    await readAgentEventFrames(response.body, controller.signal, async (frame) => {
      const ack = await processSSEEvent(frame, null, {
        request: { projectId, requestId, userId },
        flow: host,
        onAccepted: (_runId, savedMessageId) => {
          accepted = true;
          if (userMessageId && savedMessageId) store.confirmMessage(userMessageId, savedMessageId);
        },
      });
      if (ack) await postCanvasActionAck(ack);
    });
    if (!accepted) throw new FlowAgentRequestError("The request was not accepted", 0);
    return "finished";
  } catch (error) {
    controller.abort();
    if (accepted) return "finished";
    if (isActive()) {
      if (userMessageId) store.removeMessage(userMessageId);
      store.removeMessage(assistantMessageId);
    }
    throw error;
  } finally {
    const run = useAgentStore
      .getState()
      .chatHistory.find((item) => item.requestId === requestId)?.run;
    if (accepted && run && run.status !== "running" && run.status !== "interrupted")
      clearAgentSubmission(projectId);
    store.finishRequest(requestId);
  }
}
