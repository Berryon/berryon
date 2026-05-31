/**
 * Agent Client
 * Handles SSE communication with the agent backend
 * Collects canvas context, sends requests, parses streaming responses
 * Supports message_delta (streaming text) and action (canvas operations) events
 */

import { env } from "@/env";
import { useAgentStore } from "@/stores/use-agent-store";
import type { ActionStatus, AgentAction } from "@repo/shared";
import type { Editor } from "tldraw";
import { executeAction } from "./action-executor";
import { buildCanvasContext } from "./serialize-shapes";

interface SendMessageOptions {
  editor: Editor;
  projectId: string;
  message: string;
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

const GENERATION_ACTION_STATUS_TYPES = new Set([
  "generate_image",
  "generate_video",
  "create_character",
]);

/**
 * Send a message to the agent and handle SSE response
 */
export async function sendAgentMessage({
  editor,
  projectId,
  message,
}: SendMessageOptions): Promise<void> {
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
  store.addMessage("user", message);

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
        message,
        canvasContext,
        generationOverrides,
        ...(selectedSkillId ? { selectedSkillId } : {}),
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
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      // Request was intentionally aborted, not an error
      return;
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
  } finally {
    store.setWorking(false);
    store.setAbortController(null);
  }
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
      processSSEEvent(`event: ${event.event}\ndata: ${event.data}`, editor);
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
        processSSEEvent(event, editor);
      }
    }

    // Process any remaining buffer
    if (buffer.trim()) {
      processSSEEvent(buffer, editor);
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Process a single SSE event
 */
function processSSEEvent(raw: string, editor: Editor): void {
  let eventType = "";
  let data = "";

  for (const line of raw.split("\n")) {
    if (line.startsWith("event: ")) {
      eventType = line.slice(7).trim();
    } else if (line.startsWith("data: ")) {
      data = line.slice(6);
    }
  }

  if (!eventType || !data) return;

  const store = useAgentStore.getState();

  switch (eventType) {
    case "text_segment_start": {
      store.startTextSegment();
      break;
    }
    case "text_segment_end": {
      // No-op: segment boundary is implicit from the next event.
      break;
    }
    case "message_delta": {
      try {
        const parsed = JSON.parse(data) as { text: string };
        store.appendToLastAssistant(parsed.text);
      } catch {
        // Skip malformed data
      }
      break;
    }
    case "action": {
      try {
        const action = JSON.parse(data) as AgentAction;
        if (action._type !== "message") {
          if (action._type === "generation_task_submitted") {
            store.addGenerationTaskToLastAssistant({
              taskId: action.taskId,
              mediaType: action.mediaType,
              status: "queued",
              prompt: action.prompt,
              aspectRatio: action.aspectRatio,
              name: action.name,
            });
          }
          executeAction(action, { editor });
          store.addExecutedAction(action);
        }
      } catch {
        // Skip malformed data
      }
      break;
    }
    case "action_status": {
      try {
        const status = JSON.parse(data) as ActionStatus;
        if (status.taskId && GENERATION_ACTION_STATUS_TYPES.has(status.type)) {
          if (status.status === "error") {
            store.updateGenerationTaskByTaskId(status.taskId, {
              status: "failed",
              error: status.error,
            });
          }
          break;
        }
        if (status.status === "pending") {
          store.addActionToLastAssistant(status);
        } else {
          store.updateLastAssistantAction(status.type, {
            label: status.label,
            status: status.status,
            error: status.error,
          });
        }
      } catch {
        // Skip malformed data
      }
      break;
    }
    // Backward compatibility with Phase 1 text events
    case "text": {
      try {
        const parsed = JSON.parse(data) as { content: string };
        store.appendToLastAssistant(parsed.content);
      } catch {
        // Skip malformed data
      }
      break;
    }
    case "error": {
      try {
        const parsed = JSON.parse(data) as { message: string };
        store.appendToLastAssistant(`\n\nError: ${parsed.message}`);
      } catch {
        // Skip malformed data
      }
      break;
    }
    case "done":
      // Stream complete, nothing to do
      break;
  }
}
