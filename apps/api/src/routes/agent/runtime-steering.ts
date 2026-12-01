import type { AgentContextInput, AgentMessageSegment } from "@repo/shared";
import type { AgentModelSessionRequest, AgentTextMessage } from "../../lib/agent-model/types";
import { appLogger } from "../../lib/logger";
import type { AgentSteeringController, PreparedAgentSteerInput } from "./agent-steering-controller";
import { boardLogoInput } from "./brand-board-spec";
import type { EmitActionContext } from "./emit-action";
import { requiredDecompositionTool } from "./model-request";
import {
  type AgentReferenceCandidate,
  availableImageReferences,
  buildMessages,
  isReferenceUrlAllowedForProject,
} from "./prompt-messages";
import { buildProductSkillSystemBlock } from "./skill-runtime";
import type { SSEStream } from "./stream-turn";
import { switchBoardTools } from "./tools";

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
) {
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
    messages.push(
      ...buildMessages([], input.message, canvasContext, {
        currentContent: content,
        referenceImages: input.referenceImages,
        referenceCatalog: availableImageReferences({ referenceCatalog, canvasContext, projectId }),
        dynamicContext: skillBlock?.text,
      }),
    );
  }
  return { messages, referenceCatalog, canvasContext };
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
  );
  const ctx = { ...input.ctx };
  const request = { ...input.request };
  ctx.referenceRecovery = undefined;
  const wasBoard = ctx.selectedSkill?.id === "logo-brand-board";
  ctx.currentEditRequest = pending.at(-1)?.message;
  ctx.confirmedImageTarget = undefined;
  ctx.confirmedDecompositionMode = undefined;
  ctx.confirmedBriaChoice = undefined;
  ctx.referenceCatalog = prepared.referenceCatalog;
  if (prepared.canvasContext) {
    ctx.canvasContext = prepared.canvasContext;
    ctx.canvasShapeIds = new Set(prepared.canvasContext.shapes.map((shape) => shape.id));
  }
  request.requiredToolName = requiredDecompositionTool(request.tools, ctx);
  for (const steer of pending) {
    ctx.userMessage = [ctx.userMessage, steer.message].filter(Boolean).join("\n\n");
    ctx.trustedUserText = [ctx.trustedUserText, steer.message].filter(Boolean).join("\n\n");
    if (steer.generationOverrides) ctx.generationOverrides = steer.generationOverrides;
    if (steer.moodboardContext) ctx.moodboardContext = steer.moodboardContext;
    if (steer.selectedSkill) {
      ctx.selectedSkill = steer.selectedSkill;
      request.selectedSkill = steer.selectedSkill;
      request.system = request.system.filter((block) => !block.text.startsWith(SKILL_BLOCK_PREFIX));
      const block = buildProductSkillSystemBlock({
        kind: "explicit",
        confidence: 1,
        skill: steer.selectedSkill,
        candidates: [],
      });
      if (block) request.system.push(block);
    }
  }
  const boardSelected = ctx.selectedSkill?.id === "logo-brand-board";
  if (wasBoard !== boardSelected) {
    await switchBoardTools(
      request,
      boardSelected,
      Boolean(
        ctx.canvasContext?.shapes.some(
          (shape) => shape.type === "frame" && shape.id.startsWith("shape:brand-board-"),
        ),
      ),
    );
    request.requiredToolName = requiredDecompositionTool(request.tools, ctx);
  }
  if (boardSelected) {
    const logos = await boardLogoInput(ctx, ctx.currentEditRequest);
    ctx.boardLogoChoice = logos.choice;
    const visible = new Set(
      prepared.messages.flatMap((message) =>
        typeof message.content === "string"
          ? []
          : message.content.flatMap((part) => (part.type === "image" ? [part.url] : [])),
      ),
    );
    prepared.messages.push({
      role: "user",
      content: [
        { type: "text", text: logos.text },
        ...logos.urls
          .filter((url) => !visible.has(url))
          .map((url) => ({ type: "image" as const, url })),
      ],
    });
  }
  input.signal.throwIfAborted();
  const applied = await input.controller.markApplied(
    pending.map((item) => item.id),
    input.stepIndex,
  );
  if (!boardSelected) ctx.boardLogoChoice = undefined;
  Object.assign(input.ctx, ctx);
  Object.assign(input.request, request);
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
