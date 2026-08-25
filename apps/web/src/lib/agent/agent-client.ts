/**
 * Agent Client
 * Handles SSE communication with the agent backend
 * Collects canvas context, sends requests, parses streaming responses
 * Supports message_delta (streaming text) and action (canvas operations) events
 */

import { env } from "@/env";
import { generationCommandHeaders } from "@/lib/generation-command-headers";
import { useAgentStore } from "@/stores/use-agent-store";
import type { AgentComposerSegment, AgentMessageSegment } from "@repo/shared";
import type { Editor } from "tldraw";
import { executeAction } from "./action-executor";
import { type CanvasActionAck, processSSEEvent } from "./agent-sse-events";
import { buildCanvasContext } from "./serialize-shapes";

interface SendMessageOptions {
  editor: Editor;
  projectId: string;
  content: AgentComposerSegment[];
  moodboardId?: string | null;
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
  const requestId = crypto.randomUUID();

  // Create abort controller for this request
  const abortController = new AbortController();
  store.beginRequest(projectId, requestId, abortController);
  store.clearExecutedActions();
  store.setSelectedSkillId(null);

  // Add user message
  store.addMessageSegments("user", toOptimisticMessageSegments(content));

  // Add empty assistant message that we'll stream into
  store.addMessage("assistant", "");

  try {
    const body = {
      projectId,
      content,
      canvasContext,
      generationOverrides,
      ...(selectedSkillId ? { selectedSkillId } : {}),
      ...(moodboardId ? { moodboardId } : {}),
    };
    const response = await fetch(`${env.VITE_API_URL}/api/agent/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(await generationCommandHeaders()),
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

    if (!response.body) {
      throw new Error("No response body");
    }

    // Parse SSE stream
    await parseSSEStream(response.body, abortController.signal, editor, { projectId, requestId });
    return true;
  } catch (err) {
    if (!store.isActiveRequest(projectId, requestId)) return false;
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
    store.finishRequest(requestId);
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

/**
 * Parse SSE stream from response body
 */
async function parseSSEStream(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  editor: Editor,
  request: { projectId: string; requestId: string },
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const actionAcks: CanvasActionAck[] = [];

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
        const ack = await processSSEEvent(event, editor, {
          executeCanvasAction: executeAction,
          request,
        });
        if (ack) actionAcks.push(ack);
      }
    }

    // Process any remaining buffer
    if (buffer.trim()) {
      const ack = await processSSEEvent(buffer, editor, {
        executeCanvasAction: executeAction,
        request,
      });
      if (ack) actionAcks.push(ack);
    }
    await Promise.all(actionAcks.map(postCanvasActionAck));
  } finally {
    reader.releaseLock();
  }
}

async function postCanvasActionAck(ack: CanvasActionAck): Promise<void> {
  try {
    const response = await fetch(`${env.VITE_API_URL}/api/agent/actions/ack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(ack),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (error) {
    console.warn("[Agent] Failed to persist canvas action acknowledgement:", error);
  }
}
