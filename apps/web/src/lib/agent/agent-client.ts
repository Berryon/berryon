/**
 * Agent Client
 * Handles SSE communication with the agent backend
 * Collects canvas context, sends requests, parses streaming responses
 * Supports message_delta (streaming text) and action (canvas operations) events
 */

import type {
  AgentComposerSegment,
  AgentGenerationOverrides,
  AgentMessageSegment,
  AgentRunState,
} from "@repo/shared";
import { isAgentEffectSkillId, isOfficialSkillId, isPaywallError } from "@repo/shared";
import type { Editor } from "tldraw";
import { ensureGenerationTurnstileClearance } from "@/components/auth/turnstile-widget";
import { trimComposerContent } from "@/components/canvas/chat-composer-document";
import { env } from "@/env";
import { i18n } from "@/i18n";
import { getCurrentUserId } from "@/lib/auth-client";
import { ensureAppGenerationClearance } from "@/lib/generation-command-headers";
import { trackPaywallShown } from "@/lib/product-analytics";
import { queryClient } from "@/lib/query-client";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import { executeAction } from "./action-executor";
import { postCanvasActionAck } from "./agent-action-ack";
import { type AgentStreamRequest, processSSEEvent } from "./agent-sse-events";
import {
  clearAgentSubmission,
  createAgentSubmissionFingerprint,
  getAgentSubmissionId,
} from "./agent-submission";
import { buildCanvasContextWithSavedImages } from "./serialize-shapes";

export interface SendMessageOptions {
  homeSubmission?: import("@/lib/home-skill-submission").HomeSubmission;
  editor: Editor;
  projectId: string;
  content: AgentComposerSegment[];
  moodboardId?: string | null;
  skillTitle?: string;
  skillVersion?: string;
  clientSubmissionId?: string;
  generationOverrides?: AgentGenerationOverrides;
  expectedUserId?: string;
  onAccepted?: (runId: string) => void;
}

/**
 * Send a message to the agent and handle SSE response
 */
export interface AgentSendResult {
  accepted: boolean;
  status: AgentRunState["status"] | "interrupted" | null;
  runId?: string;
}

class AgentRequestError extends Error {
  constructor(
    message: string,
    readonly code: string | undefined,
  ) {
    super(message);
    this.name = "AgentRequestError";
  }
}

class AgentGenerationClearanceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgentGenerationClearanceError";
  }
}

async function requestAgentGenerationClearance() {
  try {
    await ensureGenerationTurnstileClearance(env.VITE_TURNSTILE_SITE_KEY, env.VITE_API_URL, true);
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : i18n.t("common:errors.generationVerificationFailed");
    throw new AgentGenerationClearanceError(message);
  }
}

// One in-flight HTTP submission per (project, clientSubmissionId). A double click or double Enter
// must not start a second request: beginRequest would abort the first one and the retry would race
// the server's accepted run.
const inFlightSubmissions = new Set<string>();

// A run in one of these states is settled, so the next send of the same text is a deliberate new turn.
// "running" and "interrupted" are uncertain: the server may still own the run.
function isSettledRunStatus(status: string | null | undefined) {
  return Boolean(status) && status !== "running" && status !== "interrupted";
}

export async function sendAgentMessage(options: SendMessageOptions): Promise<boolean> {
  return (await sendAgentMessageDetailed(options)).accepted;
}

export async function sendAgentMessageDetailed({
  editor,
  projectId,
  content: rawContent,
  moodboardId,
  skillTitle,
  homeSubmission,
  skillVersion,
  clientSubmissionId: explicitSubmissionId,
  generationOverrides: explicitOverrides,
  expectedUserId,
  onAccepted,
}: SendMessageOptions): Promise<AgentSendResult> {
  const content = trimComposerContent(
    rawContent.filter((segment) => segment.type !== "skill" || isOfficialSkillId(segment.skillId)),
  );
  const store = useAgentStore.getState();

  // Get generation overrides from chat composer state
  const generationOverrides = explicitSubmissionId
    ? explicitOverrides
    : store.getChatGenerationOverrides();
  const selectedSkillId =
    content.find((segment) => segment.type === "skill")?.skillId ??
    (!explicitSubmissionId && isOfficialSkillId(store.selectedSkillId)
      ? store.selectedSkillId
      : null);
  const clientSubmissionId =
    explicitSubmissionId ??
    getAgentSubmissionId(
      projectId,
      createAgentSubmissionFingerprint({
        content,
        selectedSkillId,
      }),
    );
  if (expectedUserId && getCurrentUserId() !== expectedUserId)
    return { accepted: false, status: "interrupted" };
  const inFlightKey = `${projectId}:${clientSubmissionId}`;
  if (inFlightSubmissions.has(inFlightKey)) return { accepted: false, status: "interrupted" };
  inFlightSubmissions.add(inFlightKey);
  let accepted = false;
  // Set once the server has definitively settled this submission (terminal run or 4xx rejection).
  let settled = false;
  let runId: string | undefined;
  const result = (status: AgentSendResult["status"] = null): AgentSendResult => ({
    accepted,
    status,
    ...(runId ? { runId } : {}),
  });
  const requestId = crypto.randomUUID();

  // Create abort controller for this request
  const abortController = new AbortController();
  store.beginRequest(projectId, requestId, abortController);
  store.clearExecutedActions();

  // Add user message
  const userMessageId = store.addMessageSegments(
    "user",
    toOptimisticMessageSegments(content, skillTitle),
  );

  // Add empty assistant message that we'll stream into
  const assistantMessageId = store.addMessage("assistant", "");
  let responseStarted = false;

  try {
    const canvasContext = await buildCanvasContextWithSavedImages(editor);
    const currentProject = useAIStore.getState().projectId;
    if (
      !store.isActiveRequest(projectId, requestId) ||
      (currentProject && currentProject !== projectId) ||
      (expectedUserId && getCurrentUserId() !== expectedUserId)
    )
      return result("interrupted");
    const body = {
      projectId,
      clientSubmissionId,
      content,
      canvasContext,
      generationOverrides,
      ...(homeSubmission &&
        selectedSkillId &&
        !isAgentEffectSkillId(selectedSkillId) && {
          roleBindings: homeSubmission.roleBindings,
          selectedSkillVersion: homeSubmission.catalogVersion,
          direction: homeSubmission.direction,
          quoteToken: homeSubmission.quoteToken,
        }),
      ...(selectedSkillId ? { selectedSkillId } : {}),
      ...(selectedSkillId && skillVersion && skillVersion !== "pending"
        ? { selectedSkillVersion: skillVersion }
        : {}),
      ...(moodboardId ? { moodboardId } : {}),
      // Lets the Agent answer image-only or Skill-only messages in the interface language.
      uiLocale: i18n.resolvedLanguage ?? i18n.language,
    };
    if (homeSubmission?.quoteToken) await ensureAppGenerationClearance();
    const response = await fetch(`${env.VITE_API_URL}/api/agent/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Agent-Canvas-Action-Ack": "wait",
      },
      credentials: "include",
      signal: abortController.signal,
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      // A 4xx is raised before any run exists, so the same draft may safely get a new identity.
      settled = response.status >= 400 && response.status < 500 && response.status !== 408;
      const errorText = await response.text();
      let errorMessage = `HTTP ${response.status}`;
      let errorCode: string | undefined;
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.error?.message || errorMessage;
        errorCode = errorJson.error?.code;
        if (homeSubmission?.quoteToken && errorCode === "QUOTE_CHANGED") {
          errorMessage = i18n.t("projects:home.catalog.requoteHome");
        }
      } catch {
        // Use default error message
      }
      if (isPaywallError(errorCode)) {
        trackPaywallShown("insufficient_balance", { error_code: errorCode });
        openRechargeDialog("insufficient_balance");
        errorMessage = i18n.t("canvas:chat.agentError.insufficientBalance");
      }
      throw new AgentRequestError(errorMessage, errorCode);
    }

    if (response.headers.get("Content-Type")?.includes("application/json")) {
      const json = await response.json();
      if (!json.success || !json.data?.duplicate || !json.data?.runId)
        throw new Error("Invalid Agent response");
      if (!store.isActiveRequest(projectId, requestId)) return result("interrupted");
      runId = json.data.runId;
      settled = isSettledRunStatus(json.data.status);
      store.setActiveRunId(json.data.runId);
      accepted = true;
      onAccepted?.(json.data.runId);
      if (homeSubmission?.quoteToken && json.data.deliverableId === json.data.runId) {
        // Quoted creation is committed atomically before the server acknowledges it.
        // History may already contain the originating run after a lost acknowledgement.
        if (
          useAgentStore
            .getState()
            .chatHistory.some(
              (message) =>
                message.id !== assistantMessageId &&
                message.role === "assistant" &&
                message.run?.runId === runId,
            )
        ) {
          store.removeMessage(userMessageId);
          store.removeMessage(assistantMessageId);
        } else {
          store.updateRequestRun(requestId, { runId, status: "completed" });
        }
        return result("completed");
      }
      return result();
    }
    if (!response.body) {
      throw new Error("No response body");
    }

    // Parse SSE stream
    responseStarted = true;
    await parseSSEStream(
      response.body,
      abortController.signal,
      editor,
      { projectId, requestId, userId: expectedUserId ?? getCurrentUserId() },
      (acceptedRunId) => {
        if (!store.isActiveRequest(projectId, requestId)) return;
        accepted = true;
        runId = acceptedRunId;
        onAccepted?.(acceptedRunId);
      },
    );
    if (!accepted)
      throw new Error("Agent did not acknowledge the submission. Your draft is preserved.");
    const status = useAgentStore
      .getState()
      .chatHistory.find((message) => message.requestId === requestId)?.run?.status;
    return result(status === "running" || !status ? "interrupted" : status);
  } catch (err) {
    abortController.abort();
    if (!store.isActiveRequest(projectId, requestId)) return result("interrupted");
    if (err instanceof AgentGenerationClearanceError) {
      store.updateRequestRun(requestId, { status: "failed" });
      store.addErrorToLastAssistant({
        type: "error",
        message: err.message,
        code: "GENERATION_CLEARANCE_REQUIRED",
        retryable: true,
      });
      return result("failed");
    }
    if (accepted) {
      const status = useAgentStore
        .getState()
        .chatHistory.find((message) => message.requestId === requestId)?.run?.status;
      return result(status && status !== "running" ? status : "interrupted");
    }
    if (err instanceof DOMException && err.name === "AbortError") {
      // Request was intentionally aborted, not an error
      return result("interrupted");
    }

    const outcome = useAgentStore
      .getState()
      .chatHistory.find((message) => message.requestId === requestId)?.run?.status;
    if (outcome && outcome !== "running") return result(outcome);
    store.updateRequestRun(requestId, { status: responseStarted ? "interrupted" : "failed" });

    const errorMessage = err instanceof Error ? err.message : "Unknown error";

    store.addErrorToLastAssistant({
      type: "error",
      message: errorMessage,
      code:
        err instanceof AgentRequestError && isPaywallError(err.code)
          ? err.code
          : "AGENT_REQUEST_FAILED",
      retryable: true,
    });
    return result(responseStarted ? "interrupted" : "failed");
  } finally {
    inFlightSubmissions.delete(inFlightKey);
    if (accepted && !settled)
      settled = isSettledRunStatus(
        useAgentStore.getState().chatHistory.find((message) => message.requestId === requestId)?.run
          ?.status,
      );
    // Keep the identity through disconnects, interrupted streams and uncertain outcomes so a retry
    // or reconnect replays the same submission instead of paying for a second run.
    if (!explicitSubmissionId && settled) clearAgentSubmission(projectId);
    if (accepted) {
      if (homeSubmission?.quoteToken) {
        const queryKey = ["deliverables", projectId];
        await queryClient.cancelQueries({ queryKey });
        void queryClient.invalidateQueries({ queryKey });
      }
      if (
        store.isActiveRequest(projectId, requestId) &&
        useAgentStore.getState().selectedSkillId === selectedSkillId
      )
        store.setSelectedSkillId(null);
    }
    store.finishRequest(requestId);
  }
}

export function toOptimisticMessageSegments(
  content: AgentComposerSegment[],
  skillTitle?: string,
  skillVersion?: string,
): AgentMessageSegment[] {
  return content.map((segment) => {
    if (segment.type === "text") return segment;
    if (segment.type === "skill")
      return {
        type: "skill",
        skill: {
          id: segment.skillId,
          title: skillTitle || segment.skillId,
          description: "Skill",
          version: skillVersion ?? "pending",
        },
      };
    if (segment.type === "pins") return segment;
    return {
      type: "references",
      items: segment.items.map((item) => ({
        id: `composer:${item.id}`,
        source: "attached",
        mediaType: "image",
        url: item.url,
        label: item.label,
      })),
    };
  });
}

/**
 * Parse SSE stream from response body
 */
export async function parseSSEStream(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  editor: Editor,
  request: AgentStreamRequest,
  onAccepted?: (runId: string) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      if (signal.aborted) break;

      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // Process complete SSE events (separated by double newline)
      const events = buffer.split("\n\n");
      // Keep the last incomplete chunk in buffer
      buffer = events.pop() || "";

      for (const event of events) {
        if (!event.trim()) continue;
        if (/^event: run_started$/m.test(event)) {
          const data = event.split("\n").find((line) => line.startsWith("data: "));
          const parsed = data && JSON.parse(data.slice(6));
          if (typeof parsed?.runId === "string") onAccepted?.(parsed.runId);
        }
        const ack = await processSSEEvent(event, editor, {
          executeCanvasAction: executeAction,
          request,
          requestGenerationClearance: requestAgentGenerationClearance,
        });
        if (ack) await postCanvasActionAck(ack);
      }
    }

    // Process any remaining buffer
    if (buffer.trim()) {
      if (/^event: run_started$/m.test(buffer)) {
        const data = buffer.split("\n").find((line) => line.startsWith("data: "));
        const parsed = data && JSON.parse(data.slice(6));
        if (typeof parsed?.runId === "string") onAccepted?.(parsed.runId);
      }
      const ack = await processSSEEvent(buffer, editor, {
        executeCanvasAction: executeAction,
        request,
        requestGenerationClearance: requestAgentGenerationClearance,
      });
      if (ack) await postCanvasActionAck(ack);
    }
  } finally {
    reader.releaseLock();
  }
}
