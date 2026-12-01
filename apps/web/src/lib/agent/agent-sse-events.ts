import {
  type AgentAction,
  actionStatusSchema,
  agentMessageBrandKitSegmentSchema,
  agentQuestionReceiptSchema,
  agentRunDoneSchema,
  agentSteeringAppliedSchema,
} from "@repo/shared";
import { toast } from "sonner";
import type { Editor } from "tldraw";
import { i18n } from "@/i18n";
import { getCurrentUserId } from "@/lib/auth-client";
import { applyAppendSteeringReceipt } from "@/stores/agent-append-queue";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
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
  boardSave?: true;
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
  executeCanvasAction?: ExecuteCanvasAction;
  request?: AgentStreamRequest;
  requestGenerationClearance?: () => Promise<void>;
}

export async function processSSEEvent(
  raw: string,
  editor: Editor,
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
  const visibleProjectId = useAIStore.getState().projectId;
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
      try {
        const parsed = agentMessageBrandKitSegmentSchema.safeParse(JSON.parse(data));
        if (parsed.success) store.setLastAssistantBrandKit(parsed.data);
      } catch {
        // Skip malformed data
      }
      break;
    }
    case "question": {
      if (!options.request) break;
      const receipt = agentQuestionReceiptSchema.parse(JSON.parse(data));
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
      try {
        const parsed = JSON.parse(data) as { runId?: string };
        if (options.request?.runId && parsed.runId !== options.request.runId) break;
        if (parsed.runId) store.setActiveRunId(parsed.runId);
      } catch {
        // Skip malformed data
      }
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
        if (action._type === "message") break;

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
        const success =
          (await options.executeCanvasAction?.(action, { editor })) ??
          action._type !== "create_brand_board";
        if (
          success &&
          (!options.request ||
            store.isActiveRequest(options.request.projectId, options.request.requestId))
        ) {
          store.addExecutedAction(action);
        }
        // The frame save and the terminal result each have their own acknowledgement.
        if (action._type === "generation_task_submitted" && action.boardId) break;
        if ("runId" in action && "projectId" in action && "toolCallId" in action) {
          if (action.runId && action.projectId && action.toolCallId) {
            return {
              runId: action.runId,
              projectId: action.projectId,
              toolCallId: action.toolCallId,
              success,
              ...(action._type === "create_brand_board" && { boardSave: true as const }),
              ...(!success ? { error: "Canvas action or save failed" } : {}),
              ...(success && POSITION_ACTION_TYPES.has(action._type)
                ? { canvasContext: buildCanvasContext(editor) }
                : {}),
              ...(success && action._type === "create_script" && action.shapeId
                ? {
                    canvasChange: {
                      action: "create" as const,
                      shapeIds: [action.shapeId],
                    },
                  }
                : {}),
            };
          }
        }
      } catch {
        // Skip malformed data
      }
      break;
    }
    case "action_status": {
      try {
        const status = actionStatusSchema.parse(JSON.parse(data));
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
      } catch {
        // Skip malformed data
      }
      break;
    }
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
        const parsed = JSON.parse(data) as {
          message: string;
          code?: string;
          retryable?: boolean;
        };
        store.addErrorToLastAssistant({
          type: "error",
          message: parsed.message,
          code: parsed.code,
          retryable: parsed.retryable,
        });
        if (options.request)
          store.updateRequestRun(options.request.requestId, { status: "failed" });
      } catch {
        // Skip malformed data
      }
      break;
    }
    case "done": {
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
