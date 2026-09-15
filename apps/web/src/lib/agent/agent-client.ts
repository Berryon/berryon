/**
 * Agent Client
 * Handles SSE communication with the agent backend
 * Collects canvas context, sends requests, parses streaming responses
 * Supports message_delta (streaming text) and action (canvas operations) events
 */

import type { AgentComposerSegment, AgentMessageSegment } from "@repo/shared";
import type { Editor } from "tldraw";
import { ensureGenerationTurnstileClearance } from "@/components/auth/turnstile-widget";
import { trimComposerContent } from "@/components/canvas/chat-composer-document";
import { env } from "@/env";
import { useAgentStore } from "@/stores/use-agent-store";
import { executeAction } from "./action-executor";
import { postCanvasActionAck } from "./agent-action-ack";
import { processSSEEvent } from "./agent-sse-events";
import {
  clearAgentSubmission,
  createAgentSubmissionFingerprint,
  getAgentSubmissionId,
} from "./agent-submission";
import { buildCanvasContext } from "./serialize-shapes";

interface SendMessageOptions {
  editor: Editor;
  projectId: string;
  content: AgentComposerSegment[];
  moodboardId?: string | null;
  skillTitle?: string;
  skillVersion?: string;
}

/**
 * Send a message to the agent and handle SSE response
 */
export async function sendAgentMessage({
  editor,
  projectId,
  content: rawContent,
  moodboardId,
  skillTitle,
  skillVersion,
}: SendMessageOptions): Promise<boolean> {
  const content = trimComposerContent(rawContent);
  const store = useAgentStore.getState();

  // Build canvas context from current editor state
  const canvasContext = buildCanvasContext(editor);

  // Get generation overrides from chat composer state
  const generationOverrides = store.getChatGenerationOverrides();
  const selectedSkillId =
    content.find((segment) => segment.type === "skill")?.skillId ?? store.selectedSkillId;
  const clientSubmissionId = getAgentSubmissionId(
    projectId,
    createAgentSubmissionFingerprint({
      content,
      selectedSkillId,
    }),
  );
  let accepted = false;
  const requestId = crypto.randomUUID();

  // Create abort controller for this request
  const abortController = new AbortController();
  store.beginRequest(projectId, requestId, abortController);
  store.clearExecutedActions();

  // Add user message
  store.addMessageSegments("user", toOptimisticMessageSegments(content, skillTitle));

  // Add empty assistant message that we'll stream into
  store.addMessage("assistant", "");
  let responseStarted = false;

  try {
    const body = {
      projectId,
      clientSubmissionId,
      content,
      canvasContext,
      generationOverrides,
      ...(selectedSkillId ? { selectedSkillId } : {}),
      ...(skillVersion && skillVersion !== "pending" ? { selectedSkillVersion: skillVersion } : {}),
      ...(moodboardId ? { moodboardId } : {}),
    };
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
      const errorText = await response.text();
      let errorMessage = `HTTP ${response.status}`;
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.error?.message || errorMessage;
      } catch {
        // Use default error message
      }
      throw new Error(errorMessage);
    }

    if (response.headers.get("Content-Type")?.includes("application/json")) {
      const json = await response.json();
      if (!json.success || !json.data?.duplicate || !json.data?.runId)
        throw new Error("Invalid Agent response");
      store.setActiveRunId(json.data.runId);
      accepted = true;
      return true;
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
      { projectId, requestId },
      () => {
        accepted = true;
      },
    );
    if (!accepted)
      throw new Error("Agent did not acknowledge the submission. Your draft is preserved.");
    return true;
  } catch (err) {
    abortController.abort();
    if (!store.isActiveRequest(projectId, requestId)) return false;
    if (accepted) return true;
    if (err instanceof DOMException && err.name === "AbortError") {
      // Request was intentionally aborted, not an error
      return false;
    }

    const outcome = useAgentStore
      .getState()
      .chatHistory.find((message) => message.requestId === requestId)?.run?.status;
    if (outcome && outcome !== "running") return false;
    store.updateRequestRun(requestId, { status: responseStarted ? "interrupted" : "failed" });

    const errorMessage = err instanceof Error ? err.message : "Unknown error";

    store.addErrorToLastAssistant({
      type: "error",
      message: errorMessage,
      code: "AGENT_REQUEST_FAILED",
      retryable: true,
    });
    return false;
  } finally {
    if (accepted) {
      clearAgentSubmission(projectId);
      store.setSelectedSkillId(null);
    }
    store.finishRequest(requestId);
  }
}

function toOptimisticMessageSegments(
  content: AgentComposerSegment[],
  skillTitle?: string,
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
          version: "pending",
        },
      };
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
async function parseSSEStream(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  editor: Editor,
  request: { projectId: string; requestId: string },
  onAccepted: () => void,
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
        if (/^event: run_started$/m.test(event)) onAccepted();
        const ack = await processSSEEvent(event, editor, {
          executeCanvasAction: executeAction,
          request,
          requestGenerationClearance: () =>
            ensureGenerationTurnstileClearance(env.VITE_TURNSTILE_SITE_KEY, env.VITE_API_URL),
        });
        if (ack) await postCanvasActionAck(ack);
      }
    }

    // Process any remaining buffer
    if (buffer.trim()) {
      if (/^event: run_started$/m.test(buffer)) onAccepted();
      const ack = await processSSEEvent(buffer, editor, {
        executeCanvasAction: executeAction,
        request,
        requestGenerationClearance: () =>
          ensureGenerationTurnstileClearance(env.VITE_TURNSTILE_SITE_KEY, env.VITE_API_URL),
      });
      if (ack) await postCanvasActionAck(ack);
    }
  } finally {
    reader.releaseLock();
  }
}
