import type {
  AgentContextInput,
  AgentMessageSegment,
  AgentTaskSummary,
  BrandContext,
  MoodboardContext,
} from "@repo/shared";
import { buildAgentModelSessionRequest } from "../../lib/agent-model/request";
import type {
  AgentModelSessionRequest,
  AgentModelTool,
  AgentSystemBlock,
} from "../../lib/agent-model/types";
import type { ProjectAgentMemoryContent } from "../../lib/project-agent-memory-repository";
import type { ContextBudgetTelemetry } from "./context-budget";
import {
  type AgentModelPreferences,
  type AgentRecentStepSummary,
  buildBudgetedDynamicSystemBlock,
  buildStaticSystemBlock,
} from "./prompt";
import { type AgentChatHistoryMessage, buildMessages } from "./prompt-messages";
import {
  forbidsCanvasMutation,
  forbidsMediaGeneration,
  inferExclusiveAgentToolName,
  inferRequiredAgentToolName,
} from "./required-tool-intent";
import { getAgentToolDefinition } from "./tool-registry";

const MEDIA_GENERATION_TOOLS = new Set(["generate_image", "generate_video"]);
const UNAVAILABLE_GENERATION_STATUSES = new Set(["queued", "running", "failed", "cancelled"]);
const SUPERSEDED_HISTORY_INTENT =
  /(?:旧|之前|上一|前一|历史|迭代|被替换|已替换|淘汰|废弃).{0,16}(?:图|图片|元素|版本|参考)|(?:图|图片|元素|版本|参考).{0,16}(?:旧|之前|上一|前一|历史|迭代|被替换|已替换|淘汰|废弃)|\b(?:old|previous|prior|history|iteration|superseded|obsolete)\b/i;
const ARTIFACT_KINDS = [
  { pattern: /(?:包装|packag)/i, zh: "包装图", en: "packaging image" },
  { pattern: /(?:产品效果图|产品渲染|product render)/i, zh: "产品效果图", en: "product render" },
  { pattern: /(?:海报|poster)/i, zh: "海报", en: "poster" },
  { pattern: /(?:主视觉|key visual)/i, zh: "主视觉", en: "key visual" },
  { pattern: /(?:标志|徽标|\blogo\b)/i, zh: "Logo", en: "logo" },
  { pattern: /(?:插画|illustration)/i, zh: "插画", en: "illustration" },
] as const;

interface BuildAgentSessionRequestInput {
  chatHistory: AgentChatHistoryMessage[];
  currentMessage: string;
  persistedContent?: AgentMessageSegment[];
  canvasContext: AgentContextInput;
  tools: AgentModelTool[];
  brandContext?: BrandContext;
  modelPreferences?: AgentModelPreferences;
  recentSteps?: AgentRecentStepSummary[];
  taskSummaries?: AgentTaskSummary[];
  moodboardContext?: MoodboardContext;
  referenceImages?: string[];
  projectMemory?: ProjectAgentMemoryContent;
  additionalSystemBlocks?: AgentSystemBlock[];
  enableCanvasVision?: boolean;
  enableCanvasHarness?: boolean;
  forceGenerationToolCalls?: boolean;
}

export function buildAgentSessionRequest(input: BuildAgentSessionRequestInput): {
  request: AgentModelSessionRequest;
  contextBudget: ContextBudgetTelemetry;
  guardrailResponseText?: string;
} {
  const inferredRequiredToolName = inferRequiredAgentToolName(input.currentMessage, {
    hasImageReferences: Boolean(input.referenceImages?.length),
  });
  const unavailableAgentTasks =
    input.taskSummaries?.filter(
      (task) =>
        task.source === "agent" &&
        (UNAVAILABLE_GENERATION_STATUSES.has(task.status) ||
          (task.status === "succeeded" && task.resultCount === 0)),
    ) ?? [];
  const unavailableDependency = findUnavailableDependency(
    unavailableAgentTasks,
    input.currentMessage,
  );
  const dependsOnUnavailableGeneration =
    inferredRequiredToolName === "arrange_shapes" ||
    (requestsUnavailableGenerationRevision(input.currentMessage) &&
      !explicitlyRequestsGenerationRecovery(input.currentMessage));
  const recoveryGateActive =
    input.enableCanvasHarness === true &&
    unavailableDependency !== undefined &&
    dependsOnUnavailableGeneration &&
    !allowsProceedingWithoutUnavailableOutput(input.currentMessage);
  const requiredToolName = recoveryGateActive ? undefined : inferredRequiredToolName;
  const exclusiveToolName =
    requiredToolName === inferExclusiveAgentToolName(input.currentMessage)
      ? requiredToolName
      : undefined;
  const referenceImages =
    input.enableCanvasHarness && requiredToolName === "arrange_shapes"
      ? undefined
      : input.referenceImages;
  const modelCanvasContext = filterModelCanvasContext(
    input.canvasContext,
    input.currentMessage,
    requiredToolName === "read_canvas",
  );
  const dynamicContext = buildBudgetedDynamicSystemBlock(
    modelCanvasContext,
    input.brandContext,
    input.modelPreferences,
    {
      recentSteps: input.recentSteps,
      taskSummaries: input.taskSummaries,
      moodboardContext: input.moodboardContext,
      referenceImages,
      projectMemory: input.projectMemory,
    },
  );
  const eligibleTools = forbidsMediaGeneration(input.currentMessage)
    ? input.tools.filter((tool) => !MEDIA_GENERATION_TOOLS.has(tool.name))
    : input.tools;
  let tools = eligibleTools;
  if (recoveryGateActive) {
    tools = [];
  } else if (forbidsCanvasMutation(input.currentMessage)) {
    tools = eligibleTools.filter(
      (tool) => getAgentToolDefinition(tool.name)?.mutatesCanvas !== true,
    );
  } else if (exclusiveToolName) {
    tools = eligibleTools.filter(
      (tool) => tool.name === exclusiveToolName || tool.name === "read_canvas",
    );
    if (exclusiveToolName === "move_shape") {
      tools = tools.map(requireRelativeMoveInput);
    }
  }
  const request = buildAgentModelSessionRequest({
    system: [buildStaticSystemBlock(), ...(input.additionalSystemBlocks ?? [])],
    initialMessages: buildMessages(input.chatHistory, input.currentMessage, modelCanvasContext, {
      currentContent: input.persistedContent,
      dynamicContext: dynamicContext.block.text,
      referenceImages,
      includeCanvasVisuals:
        input.enableCanvasVision &&
        !input.enableCanvasHarness &&
        requiredToolName === "arrange_shapes",
      groundVisualRoles: input.enableCanvasVision,
      groundCanvasActions: input.enableCanvasVision || input.enableCanvasHarness,
    }),
    tools,
  });
  if (requiredToolName && tools.some((tool) => tool.name === requiredToolName)) {
    request.requiredToolName = requiredToolName;
  }
  if (exclusiveToolName && tools.some((tool) => tool.name === exclusiveToolName)) {
    request.exclusiveToolName = exclusiveToolName;
  }
  return {
    request,
    contextBudget: dynamicContext.budget.telemetry,
    ...(recoveryGateActive && unavailableDependency
      ? {
          guardrailResponseText: buildGenerationRecoveryResponse(
            unavailableDependency,
            input.currentMessage,
          ),
        }
      : {}),
  };
}

function requireRelativeMoveInput(tool: AgentModelTool): AgentModelTool {
  if (tool.name !== "move_shape") return tool;
  const properties = tool.inputSchema.properties;
  if (!properties?.shapeId || !properties.relative) return tool;
  return {
    ...tool,
    description: `${tool.description} This localized correction accepts relative placement only.`,
    inputSchema: {
      ...tool.inputSchema,
      properties: {
        shapeId: properties.shapeId,
        relative: properties.relative,
      },
      required: ["shapeId", "relative"],
    },
  };
}

function filterModelCanvasContext(
  canvasContext: AgentContextInput,
  currentMessage: string,
  includeVisibleSupersededShapes: boolean,
): AgentContextInput {
  if (includeVisibleSupersededShapes) {
    return {
      ...canvasContext,
      shapes: canvasContext.shapes.map((shape) => {
        if (
          !shape.props ||
          (!("primaryArtifact" in shape.props) &&
            !("committedIdentity" in shape.props) &&
            !("committedConstraints" in shape.props))
        ) {
          return shape;
        }
        const {
          primaryArtifact: _semanticArtifact,
          committedIdentity: _semanticIdentity,
          committedConstraints: _semanticConstraints,
          ...visibleProps
        } = shape.props;
        return { ...shape, props: visibleProps };
      }),
    };
  }
  if (SUPERSEDED_HISTORY_INTENT.test(currentMessage)) {
    return canvasContext;
  }
  const selectedIds = new Set(canvasContext.selectedShapeIds);
  return {
    ...canvasContext,
    shapes: canvasContext.shapes.filter(
      (shape) => selectedIds.has(shape.id) || typeof shape.props?.supersededByShapeId !== "string",
    ),
  };
}

function findUnavailableDependency(tasks: AgentTaskSummary[], message: string) {
  const exactKindMatch = tasks.find((task) => {
    const kind = findArtifactKind(task);
    return kind?.pattern.test(message);
  });
  if (exactKindMatch) return exactKindMatch;
  return /(?:刚才|上一|前一|生成的|最终生成)|\b(?:last|previous|generated)\b/i.test(message)
    ? tasks[0]
    : undefined;
}

function buildGenerationRecoveryResponse(task: AgentTaskSummary, message: string): string {
  const error = task.errorCode ? ` / ${task.errorCode}` : "";
  const artifactKind = findArtifactKind(task);
  const submissionUnknown = task.executionPhase === "submission_unknown";
  if (/[\u3400-\u9fff]/.test(message)) {
    const status = submissionUnknown
      ? "提交状态暂时无法确认，系统正在核对；我不会自动重复提交"
      : {
          queued: "还在排队",
          running: "仍在处理中",
          failed: `生成失败${error}`,
          cancelled: "已取消",
          succeeded: "已结束但没有返回可用结果",
        }[task.status];
    let recovery = `让我“重新生成${artifactKind?.zh ?? fallbackArtifactLabel(task, "zh")}”`;
    if (submissionUnknown) recovery = "等核对完成后再继续";
    else if (task.status === "queued" || task.status === "running") recovery = "等它完成后再继续";
    return `刚才请求的${artifactKind?.zh ?? fallbackArtifactLabel(task, "zh")}${status ?? `目前不可用${error}`}，所以我没有执行依赖它的画布操作，也不会把缺失内容当作已完成。你可以${recovery}，或者明确说“只用现有内容继续”。`;
  }
  const status = submissionUnknown
    ? "has an uncertain submission state while the system reconciles it; I will not resubmit it automatically"
    : {
        queued: "is still queued",
        running: "is still processing",
        failed: `failed${error}`,
        cancelled: "was cancelled",
        succeeded: "finished without a usable result",
      }[task.status];
  let recovery = `ask me to “regenerate the ${artifactKind?.en ?? fallbackArtifactLabel(task, "en")}”`;
  if (submissionUnknown) recovery = "wait for reconciliation to finish";
  else if (task.status === "queued" || task.status === "running")
    recovery = "wait for it to finish";
  return `The requested ${artifactKind?.en ?? fallbackArtifactLabel(task, "en")} ${status ?? `is currently unavailable${error}`}, so I did not run the dependent canvas action or treat the missing content as complete. You can ${recovery}, or say “continue using only existing content.”`;
}

function findArtifactKind(task: AgentTaskSummary) {
  const description = `${task.artifactIntent ?? ""} ${task.prompt ?? ""}`;
  return ARTIFACT_KINDS.find((kind) => kind.pattern.test(description));
}

function fallbackArtifactLabel(task: AgentTaskSummary, language: "zh" | "en") {
  const isVideo = task.type.includes("video");
  if (language === "zh") return isVideo ? "缺失视频" : "缺失图片";
  return isVideo ? "missing video" : "missing image";
}

function allowsProceedingWithoutUnavailableOutput(message: string): boolean {
  return /(?:忽略|跳过|先不管|不等|不用等).{0,24}(?:失败|缺失|未完成|生成|产物|任务)|(?:只|仅).{0,12}(?:处理|排列|排版|移动|使用)?.{0,8}(?:现有|已有).{0,12}(?:元素|内容|图片|图形|产物)|\b(?:proceed|continue|go ahead)\b.{0,40}\bwithout\b|\b(?:only|just)\b.{0,20}\bexisting\b/i.test(
    message,
  );
}

function explicitlyRequestsGenerationRecovery(message: string): boolean {
  return /(?:重新生成|再次生成|重试|再试一次|重新做|重做|再做(?:一|1)?张|新生成)|\b(?:regenerate|retry|try again|redo|generate a new)\b/i.test(
    message,
  );
}

function requestsUnavailableGenerationRevision(message: string): boolean {
  return /(?:基于|根据|沿用).{0,16}(?:当前|上一|刚才|前一).{0,8}(?:图|图片|视频|产物)|(?:当前|上一|刚才|前一).{0,8}(?:图|图片|视频|产物).{0,16}(?:改|修改|精炼|优化)|(?:改|精炼|优化)(?:一|1)?版|\b(?:revise|refine|edit|improve)\b.{0,30}\b(?:current|last|previous|image|video|output)\b/i.test(
    message,
  );
}
