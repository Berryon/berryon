import type { AgentContextInput, AgentMessageSegment } from "@repo/shared";
import type { AgentModelSessionRequest, AgentTextMessage } from "../../lib/agent-model/types";
import { appLogger } from "../../lib/logger";
import type { AgentSteeringController, PreparedAgentSteerInput } from "./agent-steering-controller";
import type { EmitActionContext } from "./emit-action";
import { requiredDecompositionTool } from "./model-request";
import {
  type AgentReferenceCandidate,
  availableImageReferences,
  buildMessages,
  isReferenceUrlAllowedForProject,
} from "./prompt-messages";
import { type AgentResponseLanguage, continueResponseLanguage } from "./response-language";
import { buildProductSkillSystemBlock } from "./skill-runtime";
import type { SSEStream } from "./stream-turn";

const SKILL_BLOCK_PREFIX = "## User-selected Skill\n";

export function selectedSkillBlock(request: AgentModelSessionRequest): string | undefined {
  return request.system.find((block) => block.text.startsWith(SKILL_BLOCK_PREFIX))?.text;
}

export function selectLatestCanvasContext(
  current: AgentContextInput | undefined,
  incoming: AgentContextInput,
): AgentContextInput {
  if (current?.snapshotSequence === undefined) return incoming;
  if (
    incoming.snapshotSequence !== undefined &&
    incoming.snapshotSequence >= current.snapshotSequence
  )
    return incoming;
  return current;
}

/** References already in use keep their IDs, even when a later composer reuses a local ID. */
export function prepareSteeringMessages(
  projectId: string,
  inputs: PreparedAgentSteerInput[],
  currentCatalog: AgentReferenceCandidate[] = [],
  currentCanvasContext?: AgentContextInput,
  currentLanguage?: AgentResponseLanguage,
) {
  let responseLanguage = currentLanguage;
  const referenceCatalog = currentCatalog.map((reference) => ({
    ...reference,
    currentTurn: false,
  }));
  const messages: AgentTextMessage[] = [];
  let canvasContext = currentCanvasContext;
  for (const input of inputs) {
    canvasContext = selectLatestCanvasContext(canvasContext, input.canvasContext);
    const content: AgentMessageSegment[] = input.persistedContent.map((segment) => {
      if (segment.type !== "references") return segment;
      return {
        ...segment,
        items: segment.items.map((item) => {
          if (
            item.mediaType !== "image" ||
            !item.url ||
            !isReferenceUrlAllowedForProject(item.url, projectId)
          )
            return item;
          const existing = referenceCatalog.find((reference) => reference.id === item.id);
          const id = existing && existing.url !== item.url ? `${input.id}:${item.id}` : item.id;
          const candidate = referenceCatalog.find((reference) => reference.id === id);
          if (candidate) candidate.currentTurn = true;
          else
            referenceCatalog.push({
              id,
              url: item.url,
              label: item.label || id,
              source: item.source,
              ...(item.shapeId ? { shapeId: item.shapeId } : {}),
              currentTurn: true,
            });
          return { ...item, id };
        }),
      };
    });
    const skillBlock =
      input.selectedSkill &&
      buildProductSkillSystemBlock({
        kind: "explicit",
        confidence: 1,
        skill: input.selectedSkill,
        candidates: [],
      });
    responseLanguage = continueResponseLanguage(
      responseLanguage,
      input.persistedContent
        .flatMap((segment) => (segment.type === "text" ? [segment.content] : []))
        .join("\n"),
    );
    messages.push(
      ...buildMessages([], input.message, canvasContext, {
        responseLanguage,
        currentContent: content,
        referenceImages: input.referenceImages,
        referenceCatalog: availableImageReferences({ referenceCatalog, canvasContext, projectId }),
        dynamicContext: skillBlock?.text,
      }),
    );
  }
  return { messages, referenceCatalog, canvasContext, responseLanguage };
}

export async function applyPendingSteering(input: {
  controller?: AgentSteeringController;
  request: AgentModelSessionRequest;
  ctx: EmitActionContext;
  stream: SSEStream;
  signal: AbortSignal;
  stepIndex: number;
}): Promise<AgentTextMessage[]> {
  if (!input.controller || input.signal.aborted) return [];
  const pending = await input.controller.takePending();
  if (input.signal.aborted || pending.length === 0) return [];
  const prepared = prepareSteeringMessages(
    input.ctx.projectId,
    pending,
    input.ctx.referenceCatalog,
    input.ctx.canvasContext,
    input.ctx.responseLanguage,
  );
  input.signal.throwIfAborted();
  const applied = await input.controller.markApplied(
    pending.map((item) => item.id),
    input.stepIndex,
  );
  input.ctx.referenceRecovery = undefined;
  input.ctx.responseLanguage = prepared.responseLanguage;
  input.request.responseLanguage = prepared.responseLanguage;
  input.ctx.currentEditRequest = pending.at(-1)?.message;
  input.ctx.confirmedImageTarget = undefined;
  input.ctx.confirmedDecompositionMode = undefined;
  input.ctx.confirmedBriaChoice = undefined;
  input.ctx.referenceCatalog = prepared.referenceCatalog;
  if (prepared.canvasContext) {
    input.ctx.canvasContext = prepared.canvasContext;
    input.ctx.canvasShapeIds = new Set(prepared.canvasContext.shapes.map((shape) => shape.id));
  }
  input.request.requiredToolName = requiredDecompositionTool(input.request.tools, input.ctx);
  for (const steer of pending) {
    input.ctx.copySources = [
      steer.message,
      ...(input.ctx.copySources ?? [input.ctx.userMessage ?? ""]),
    ];
    input.ctx.userMessage = [input.ctx.userMessage, steer.message].filter(Boolean).join("\n\n");
    input.ctx.trustedUserText = [input.ctx.trustedUserText, steer.message]
      .filter(Boolean)
      .join("\n\n");
    if (steer.generationOverrides) input.ctx.generationOverrides = steer.generationOverrides;
    if (steer.moodboardContext) input.ctx.moodboardContext = steer.moodboardContext;
    if (steer.selectedSkill) {
      input.ctx.selectedSkill = steer.selectedSkill;
      input.request.selectedSkill = steer.selectedSkill;
      input.request.system = input.request.system.filter(
        (block) => !block.text.startsWith(SKILL_BLOCK_PREFIX),
      );
      const block = buildProductSkillSystemBlock({
        kind: "explicit",
        confidence: 1,
        skill: steer.selectedSkill,
        candidates: [],
      });
      if (block) input.request.system.push(block);
    }
  }
  // Recovery uses this request history; adapters keep their own provider conversation.
  input.request.initialMessages.push(...prepared.messages);
  for (const payload of applied) {
    try {
      await input.stream.writeSSE({ event: "steering_applied", data: JSON.stringify(payload) });
    } catch (error) {
      // Durable applied state remains available when the notification connection disappears.
      appLogger.warn(
        { err: error, runId: input.ctx.runId },
        "Steering notification delivery failed",
      );
    }
  }
  return prepared.messages;
}

export function toMastraSteeringMessages(
  messages: AgentTextMessage[],
  runId: string,
  stepIndex: number,
) {
  return messages.map((message, index) => ({
    id: `steering-${runId}-${stepIndex}-${index}`,
    role: "user" as const,
    createdAt: new Date(),
    content: {
      format: 2 as const,
      parts:
        typeof message.content === "string"
          ? [{ type: "text" as const, text: message.content }]
          : message.content.map((block) =>
              block.type === "text"
                ? { type: "text" as const, text: block.text }
                : { type: "file" as const, mimeType: "image/*", data: block.url },
            ),
    },
  }));
}
