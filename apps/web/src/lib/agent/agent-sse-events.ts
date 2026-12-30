import {
  type AgentAction,
  actionStatusSchema,
  agentActionSchema,
  agentMessageBrandKitSegmentSchema,
  agentQuestionReceiptSchema,
  agentRunDoneSchema,
  agentSteeringAppliedSchema,
  type EditFilmAction,
  type EditFlowAction,
  type FlowAgentEditResult,
  type RequestFilmAudioAction,
  type RequestFlowMediaAction,
  type RequestFlowRunAction,
} from "@repo/shared";
import { toast } from "sonner";
import type { Editor } from "tldraw";
import { z } from "zod";
import { i18n } from "@/i18n";
import { getCurrentUserId } from "@/lib/auth-client";
import { applyAppendSteeringReceipt } from "@/stores/agent-append-queue";
import { applyAgentDraft, clearAgentDraft } from "@/stores/agent-draft-store";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { rememberInspirationPreviews } from "./inspiration-previews";
import { buildCanvasContext, type CanvasContext } from "./serialize-shapes";

const GENERATION_ACTION_STATUS_TYPES = new Set([
  "generate_image",
  "generate_video",
  "create_character",
]);
const POSITION_ACTION_TYPES = new Set(["move_shape", "arrange_shapes"]);

type ExecuteCanvasAction = (
  action: AgentAction,
  context: { editor: Editor },
) => boolean | Promise<boolean>;

export interface CanvasActionAck {
  runId: string;
  projectId: string;
  toolCallId: string;
  success: boolean;
  error?: string;
  canvasContext?: CanvasContext;
  canvasChange?: {
    action: "create" | "update" | "delete";
    shapeIds: string[];
    taskId?: string;
  };
  flowResult?: FlowAgentEditResult;
}

interface FlowResponse {
  success: boolean;
  error?: string;
  result: FlowAgentEditResult;
}
export interface FlowAgentHost {
  projectId: string;
  execute: (
    action:
      | EditFilmAction
      | RequestFilmAudioAction
      | EditFlowAction
      | RequestFlowRunAction
      | RequestFlowMediaAction,
    isActive?: () => boolean,
  ) => FlowResponse | Promise<FlowResponse>;
}

export interface AgentStreamRequest {
  projectId: string;
  requestId: string;
  userId?: string;
  runId?: string;
  claimDelivery?: (notice: unknown) => Promise<{
    event: "action" | "generation_clearance_required";
    data: string;
    expiresAt: number;
  } | null>;
}

interface ProcessSSEEventOptions {
  onAccepted?: (runId: string, userMessageId?: string) => void;
  executeCanvasAction?: ExecuteCanvasAction;
  request?: AgentStreamRequest;
  requestGenerationClearance?: () => Promise<void>;
  flow?: FlowAgentHost;
}

const messageDraftSchema = z.object({
  reset: z.boolean().optional(),
  text: z.string().optional(),
});

const streamErrorSchema = z.object({
  message: z.string(),
  code: z.string().optional(),
  retryable: z.boolean().optional(),
});

function readOptionalData(data: string): unknown {
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

export async function processSSEEvent(
  raw: string,
  editor: Editor | null,
  options: ProcessSSEEventOptions = {},
): Promise<CanvasActionAck | null> {
  let eventType = "";
  let data = "";

  for (const line of raw.split("\n")) {
    if (line.startsWith("event: ")) {
      eventType = line.slice(7).trim();
    } else if (line.startsWith("data: ")) {
      data = line.slice(6);
    }
  }

  if (!eventType || !data) return null;

  const store = useAgentStore.getState();
  if (options.request?.userId && options.request.userId !== getCurrentUserId()) return null;
  const visibleProjectId = options.flow?.projectId ?? useAIStore.getState().projectId;
  if (
    options.request &&
    (!store.isActiveRequest(options.request.projectId, options.request.requestId) ||
      (visibleProjectId && visibleProjectId !== options.request.projectId))
  ) {
    return null;
  }

  switch (eventType) {
    case "steering_applied": {
      if (!options.request || !store.activeRunId) break;
      const parsed = agentSteeringAppliedSchema.parse(JSON.parse(data));
      store.upsertSteeringMessage(
        options.request.projectId,
        options.request.requestId,
        store.activeRunId,
        {
          id: parsed.userMessageId,
          role: "user",
          content: parsed.content,
          createdAt: parsed.createdAt,
        },
      );
      applyAppendSteeringReceipt(options.request.projectId, store.activeRunId, parsed);
      break;
    }
    case "brand_context": {
      const parsed = agentMessageBrandKitSegmentSchema.safeParse(readOptionalData(data));
      if (parsed.success) store.setLastAssistantBrandKit(parsed.data);
      break;
    }
    case "question": {
      if (!options.request) break;
      const receipt = agentQuestionReceiptSchema.parse(JSON.parse(data));
      clearAgentDraft();
      store.applyQuestion(options.request.projectId, receipt, options.request.requestId);
      break;
    }
    case "question_client_delivery": {
      const delivery = await options.request?.claimDelivery?.(JSON.parse(data));
      if (delivery && performance.now() < delivery.expiresAt)
        return processSSEEvent(`event: ${delivery.event}\ndata: ${delivery.data}`, editor, options);
      break;
    }
    case "run_started": {
      const parsed = readOptionalData(data);
      if (!parsed || typeof parsed !== "object" || !("runId" in parsed)) break;
      if (options.request?.runId && parsed.runId !== options.request.runId) break;
      if (typeof parsed.runId !== "string" || !parsed.runId.trim()) break;
      options.onAccepted?.(
        parsed.runId,
        "userMessageId" in parsed && typeof parsed.userMessageId === "string"
          ? parsed.userMessageId
          : undefined,
      );
      store.setActiveRunId(parsed.runId);
      break;
    }
    case "generation_clearance_required": {
      await options.requestGenerationClearance?.();
      break;
    }
    case "text_segment_start": {
      store.startTextSegment();
      break;
    }
    case "text_segment_end": {
      break;
    }
    case "message_draft": {
      const parsed = messageDraftSchema.safeParse(readOptionalData(data));
      if (parsed.success && store.activeRequestId)
        applyAgentDraft(store.activeRequestId, parsed.data);
      break;
    }
    case "message_delta":
    case "text": {
      const parsed = readOptionalData(data);
      if (!parsed || typeof parsed !== "object") break;
      const text =
        eventType === "message_delta"
          ? "text" in parsed && parsed.text
          : "content" in parsed && parsed.content;
      if (typeof text === "string") {
        clearAgentDraft();
        store.appendToLastAssistant(text);
      }
      break;
    }
    case "action": {
      const parsed = agentActionSchema.safeParse(readOptionalData(data));
      if (!parsed.success || parsed.data._type === "message") break;
      const action = parsed.data;
      if (
        action._type === "edit_film" ||
        action._type === "request_film_audio" ||
        action._type === "edit_flow" ||
        action._type === "request_flow_run" ||
        action._type === "request_flow_media"
      ) {
        const { runId, projectId, toolCallId } = action;
        if (!options.flow || options.flow.projectId !== projectId)
          return { runId, projectId, toolCallId, success: false, error: "Canvas is not open" };
        const { success, error, result } = await options.flow.execute(
          action,
          () => !options.request || store.isActiveRequest(projectId, options.request.requestId),
        );
        return { runId, projectId, toolCallId, success, error, flowResult: result };
      }
      if (!editor) break;
      if (action._type === "generation_task_submitted") {
        store.addGenerationTaskToLastAssistant({
          taskId: action.taskId,
          mediaType: action.mediaType,
          ...(action.operation && {
            operation: action.operation,
            sourceShapeId: action.sourceShapeId,
          }),
          status: action.status ?? "queued",
          prompt: action.prompt,
          aspectRatio: action.aspectRatio,
          name: action.name,
        });
      }
      let success: boolean;
      try {
        success = (await options.executeCanvasAction?.(action, { editor })) ?? true;
      } catch {
        success = false;
      }
      if (
        success &&
        (!options.request ||
          store.isActiveRequest(options.request.projectId, options.request.requestId))
      ) {
        store.addExecutedAction(action);
      }
      if (!("runId" in action) || !action.runId || !action.projectId || !action.toolCallId) break;
      const { runId, projectId, toolCallId } = action;
      const ack = { runId, projectId, toolCallId, success };
      if (!success) return { ...ack, error: "Canvas action or save failed" };
      if (POSITION_ACTION_TYPES.has(action._type)) {
        try {
          return { ...ack, canvasContext: buildCanvasContext(editor) };
        } catch {
          return {
            ...ack,
            success: false,
            error: "Canvas action completed but layout verification failed",
          };
        }
      }
      if (action._type === "create_script" && action.shapeId) {
        return { ...ack, canvasChange: { action: "create", shapeIds: [action.shapeId] } };
      }
      return ack;
    }
    case "inspiration_previews":
      rememberInspirationPreviews(readOptionalData(data));
      break;
    case "action_status": {
      const parsed = actionStatusSchema.safeParse(readOptionalData(data));
      if (!parsed.success) break;
      const status = parsed.data;
      if (status.status === "error" && status.errorCode === "GENERATION_CONTENT_BLOCKED") {
        status.error = i18n.t("common:errors.generationNotAllowed");
        toast.error(status.error, { id: "generation-content-blocked" });
      }
      if (status.toolCallId) {
        if (!store.updateLastAssistantAction(status.type, status)) {
          store.addActionToLastAssistant(status);
        }
        break;
      }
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
        const didUpdate = store.updateLastAssistantAction(status.type, {
          label: status.label,
          status: status.status,
          error: status.error,
        });
        if (!didUpdate && status.status === "error") {
          store.addActionToLastAssistant(status);
        }
      }
      break;
    }
    case "error": {
      const parsed = streamErrorSchema.safeParse(readOptionalData(data));
      if (!parsed.success) break;
      clearAgentDraft();
      store.addErrorToLastAssistant({ type: "error", ...parsed.data });
      if (options.request) store.updateRequestRun(options.request.requestId, { status: "failed" });
      break;
    }
    case "done": {
      clearAgentDraft();
      const parsed = agentRunDoneSchema.parse({
        runId: store.activeRunId,
        ...JSON.parse(data),
      });
      if (store.activeRunId && parsed.runId !== store.activeRunId)
        throw new Error("Agent run ID mismatch");
      if (options.request) store.updateRequestRun(options.request.requestId, parsed);
      break;
    }
  }
  return null;
}

export async function readAgentEventFrames(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  handleFrame: (frame: string) => Promise<void>,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() || "";
      for (const frame of frames) if (frame.trim()) await handleFrame(frame);
    }
    const rest = buffer + decoder.decode();
    if (!signal.aborted && rest.trim()) await handleFrame(rest);
  } finally {
    reader.releaseLock();
  }
}
