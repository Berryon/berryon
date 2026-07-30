/**
 * Agent Client
 * Handles SSE communication with the agent backend
 * Collects canvas context, sends requests, parses streaming responses
 * Supports message_delta (streaming text) and action (canvas operations) events
 */

import { env } from "@/env";
import { useAgentStore } from "@/stores/use-agent-store";
import type { AgentComposerSegment, AgentMessageSegment } from "@repo/shared";
import type { Editor } from "tldraw";
import { executeAction } from "./action-executor";
import { processSSEEvent } from "./agent-sse-events";
import { buildCanvasContext } from "./serialize-shapes";

interface SendMessageOptions {
  editor: Editor;
  projectId: string;
  content: AgentComposerSegment[];
  moodboardId?: string | null;
}

type ConfirmationDecision = "confirm" | "cancel";

interface DecideAgentConfirmationOptions {
  confirmationId: string;
  decision: ConfirmationDecision;
  editor?: Editor | null;
}

interface ConfirmationDecisionResponse {
  success: boolean;
  data: {
    confirmationId: string;
    status: "confirmed" | "cancelled";
    streamEvents?: Array<{ event: string; data: string }>;
  };
  error?: { message?: string };
}

/**
 * Send a message to the agent and handle SSE response
 */
export async function sendAgentMessage({
  editor,
  projectId,
  content,
  moodboardId,
}: SendMessageOptions): Promise<boolean> {
  const store = useAgentStore.getState();

  // Build canvas context from current editor state
  const canvasContext = buildCanvasContext(editor);

  // Get generation overrides from chat composer state
  const generationOverrides = store.getChatGenerationOverrides();
  const selectedSkillId = store.selectedSkillId;

  // Create abort controller for this request
  const abortController = new AbortController();
  store.setAbortController(abortController);
  store.setWorking(true);
  store.clearExecutedActions();
  store.setSelectedSkillId(null);

  // Add user message
  store.addMessageSegments("user", toOptimisticMessageSegments(content));

  // Add empty assistant message that we'll stream into
  store.addMessage("assistant", "");

  try {
    const response = await fetch(`${env.VITE_API_URL}/api/agent/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      signal: abortController.signal,
      body: JSON.stringify({
        projectId,
        content,
        canvasContext,
        generationOverrides,
        ...(selectedSkillId ? { selectedSkillId } : {}),
        ...(moodboardId ? { moodboardId } : {}),
      }),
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

    if (!response.body) {
      throw new Error("No response body");
    }

    // Parse SSE stream
    await parseSSEStream(response.body, abortController.signal, editor);
    return true;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      // Request was intentionally aborted, not an error
      return false;
    }

    const errorMessage = err instanceof Error ? err.message : "Unknown error";

    // Update the last assistant message with error
    const state = useAgentStore.getState();
    const lastMsg = state.chatHistory[state.chatHistory.length - 1];
    const hasContent = lastMsg?.segments.some(
      (seg) => seg.type === "text" && seg.content.length > 0,
    );
    if (lastMsg?.role === "assistant" && !hasContent) {
      // Replace empty assistant message with error
      store.appendToLastAssistant(`Error: ${errorMessage}`);
    }
    return false;
  } finally {
    store.setWorking(false);
    store.setAbortController(null);
  }
}

function toOptimisticMessageSegments(content: AgentComposerSegment[]): AgentMessageSegment[] {
  return content.map((segment) => {
    if (segment.type === "text") return segment;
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

export async function decideAgentConfirmation({
  confirmationId,
  decision,
  editor,
}: DecideAgentConfirmationOptions): Promise<ConfirmationDecisionResponse["data"]> {
  const response = await fetch(`${env.VITE_API_URL}/api/agent/confirmations/${decision}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ confirmationId }),
  });
  const json = (await response.json()) as ConfirmationDecisionResponse;
  if (!response.ok || !json.success) {
    throw new Error(json.error?.message || `Failed to ${decision} confirmation`);
  }

  if (editor) {
    for (const event of json.data.streamEvents ?? []) {
      processSSEEvent(`event: ${event.event}\ndata: ${event.data}`, editor, {
        executeCanvasAction: executeAction,
      });
    }
  }

  return json.data;
}

/**
 * Parse SSE stream from response body
 */
async function parseSSEStream(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  editor: Editor,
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
        processSSEEvent(event, editor, { executeCanvasAction: executeAction });
      }
    }

    // Process any remaining buffer
    if (buffer.trim()) {
      processSSEEvent(buffer, editor, { executeCanvasAction: executeAction });
    }
  } finally {
    reader.releaseLock();
  }
}
