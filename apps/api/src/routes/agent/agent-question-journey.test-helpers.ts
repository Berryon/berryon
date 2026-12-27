import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import {
  type AgentContextInput,
  type AgentMessageSegment,
  type AgentQuestionReceipt,
  type AgentRunState,
  agentQuestionReceiptSchema,
  publicMediaAssets,
} from "@repo/shared";
import { eq, sql } from "drizzle-orm";
import type { Hono } from "hono";
import { expect } from "vitest";
import { db } from "../../db";
import { generationTasks, projects } from "../../db/schema";
import * as questionPersistence from "./agent-question-persistence";
import { parseSSE } from "./chat-message-segments.test-helpers";

export const owner = "question-journey-owner";

export const projectImageUrls = [
  publicMediaAssets["/background-remover/portrait-original.webp"].url,
  publicMediaAssets["/background-remover/product-cutout.webp"].url,
  publicMediaAssets["/tool-examples/upscaler-portrait-before.webp"].url,
];
export const imageIds = ["shape:original", "shape:revision"];
export const emptyCanvas: AgentContextInput = {
  shapes: [],
  selectedShapeIds: [],
  viewportBounds: { x: 0, y: 0, w: 1200, h: 800 },
};

export function imageCanvas(urls = projectImageUrls): AgentContextInput {
  return {
    ...emptyCanvas,
    shapes: imageIds.map((id, index) => ({
      id,
      type: "image",
      x: index * 500,
      y: 0,
      w: 400,
      h: 300,
      props: { assetUrl: urls[index] },
    })),
  };
}

export function saveCanvas(projectId: string, canvas: AgentContextInput) {
  const store = Object.fromEntries(
    canvas.shapes.flatMap((image) => {
      const assetId = `asset:${image.id.slice("shape:".length)}`;
      return [
        [image.id, { ...image, typeName: "shape", props: { assetId, w: image.w, h: image.h } }],
        [
          assetId,
          {
            id: assetId,
            typeName: "asset",
            type: "image",
            props: { src: image.props?.assetUrl, w: image.w, h: image.h },
          },
        ],
      ];
    }),
  );
  return db
    .update(projects)
    .set({
      canvasData: { document: { store } },
      reviewRevision: sql`${projects.reviewRevision} + 1`,
    })
    .where(eq(projects.id, projectId));
}

export type ModelToolCall = { id: string; name: string; input: Record<string, unknown> };
export type ModelResponder = (
  step: number,
  prompt: string,
) => ModelToolCall | ModelToolCall[] | string;

export function createScriptedModel(respond: ModelResponder, firstNarration?: string) {
  let step = 0;
  return new MastraLanguageModelV2Mock({
    doStream: async ({ prompt }) => {
      const index = step++;
      const response = respond(index, JSON.stringify(prompt));
      return {
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue({ type: "stream-start", warnings: [] });
            const text =
              typeof response === "string" ? response : index === 0 ? firstNarration : undefined;
            if (text) {
              controller.enqueue({ type: "text-start", id: "fixture-message" });
              controller.enqueue({ type: "text-delta", id: "fixture-message", delta: text });
              controller.enqueue({ type: "text-end", id: "fixture-message" });
            }
            if (typeof response !== "string") {
              const calls = Array.isArray(response) ? response : [response];
              for (const call of calls) {
                controller.enqueue({ type: "tool-input-start", id: call.id, toolName: call.name });
                controller.enqueue({
                  type: "tool-input-delta",
                  id: call.id,
                  delta: JSON.stringify(call.input),
                });
                controller.enqueue({ type: "tool-input-end", id: call.id });
              }
            }
            controller.enqueue({
              type: "finish",
              finishReason: typeof response === "string" ? "stop" : "tool-calls",
              usage: { inputTokens: 12, outputTokens: 6, totalTokens: 18 },
            });
            controller.close();
          },
        }),
      };
    },
  });
}

export function post(app: Pick<Hono, "request">, path: string, payload: unknown, userId = owner) {
  return app.request(`/api/agent/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-fixture-user": userId },
    body: JSON.stringify(payload),
  });
}

export async function readEvents(response: Response) {
  const body = await response.text();
  expect(response.status, body).toBe(200);
  expect(response.headers.get("content-type")).toContain("text/event-stream");
  const events = parseSSE(body);
  expect(events.filter(({ event }) => event === "error")).toEqual([]);
  return events;
}

export function pendingQuestion(events: Awaited<ReturnType<typeof readEvents>>, kind: string) {
  const pending = events.filter(
    ({ event, data }) =>
      event === "question" &&
      agentQuestionReceiptSchema.safeParse(data).data?.question.status === "pending",
  );
  expect(pending).toHaveLength(1);
  const receipt = agentQuestionReceiptSchema.parse(pending[0]?.data);
  expect(receipt.question.question.kind).toBe(kind);
  expect(events.filter(({ event }) => event === "action")).toEqual([]);
  return receipt;
}

export function questionScope(projectId: string, receipt: AgentQuestionReceipt) {
  return { projectId, runId: receipt.question.runId, questionId: receipt.question.id };
}

export function imageCandidate(receipt: AgentQuestionReceipt, shapeId: string) {
  const prompt = receipt.question.question;
  const candidate =
    prompt.kind === "image"
      ? prompt.candidates.find((item) => item.shapeId === shapeId)
      : undefined;
  if (!candidate) throw new Error(`Missing picker candidate ${shapeId}`);
  return candidate;
}

export async function getAssistant(app: Pick<Hono, "request">, projectId: string) {
  const response = await app.request(`/api/agent/messages?projectId=${projectId}`, {
    headers: { "x-fixture-user": owner },
  });
  expect(response.status).toBe(200);
  const result = (await response.json()) as {
    data: {
      messages: Array<{
        id: string;
        role: string;
        content: AgentMessageSegment[];
        run?: AgentRunState;
      }>;
    };
  };
  expect(result.data.messages.map((message) => message.role)).toEqual(["user", "assistant"]);
  return result.data.messages[1];
}

export async function getQuestion(
  app: Pick<Hono, "request">,
  scope: ReturnType<typeof questionScope>,
) {
  const response = await post(app, "questions/get", scope);
  expect(response.status).toBe(200);
  return parseQuestionResponse(response);
}

export function projectGenerationTasks(projectId: string) {
  return db.select().from(generationTasks).where(eq(generationTasks.projectId, projectId));
}

export async function expectQueuedDecomposition(
  scope: ReturnType<typeof questionScope>,
  taskId: unknown,
  toolCallId: string,
  source: { shapeId?: string; url: string },
) {
  expect(await projectGenerationTasks(scope.projectId)).toMatchObject([
    {
      id: taskId,
      source: "agent",
      type: "image_generate",
      providerModel: "seedream-5-pro",
      status: "queued",
      idempotencyKey: `agent:${scope.runId}:${toolCallId}`,
      requestPayload: {
        operation: "decompose",
        payload: { imageUrl: source.url },
        metadata: {
          agent: {
            runId: scope.runId,
            toolCallId,
            toolName: "decompose_image",
            sourceShapeId: source.shapeId,
          },
        },
      },
    },
  ]);
}

export async function claimDelivery(
  app: Pick<Hono, "request">,
  scope: ReturnType<typeof questionScope>,
  id: string,
  claimId: string,
) {
  const response = await post(app, "questions/claim-delivery", { ...scope, id, claimId });
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    data: { delivery: { event: string; data: string } | null };
  };
  return body.data.delivery;
}

export async function parseQuestionResponse(response: Response) {
  const body = (await response.json()) as { data: unknown };
  return agentQuestionReceiptSchema.parse(body.data);
}

export async function startImageChat(app: Pick<Hono, "request">, projectId: string) {
  const canvasContext = imageCanvas();
  await saveCanvas(projectId, canvasContext);
  const response = await post(app, "chat", {
    agentEngine: "mastra",
    projectId,
    message: "Edit this image to black and white.",
    canvasContext,
  });
  return { response, canvasContext };
}

export async function startImageQuestion(app: Pick<Hono, "request">, projectId: string) {
  const { response, canvasContext } = await startImageChat(app, projectId);
  const receipt = pendingQuestion(await readEvents(response), "image");
  return { receipt, scope: questionScope(projectId, receipt), canvasContext };
}

export async function acceptWithoutResuming(
  scope: ReturnType<typeof questionScope>,
  answer: string,
) {
  const scoped = { ...scope, userId: owner };
  const stored = await questionPersistence.getAgentQuestion(scoped);
  if (!stored) throw new Error("Missing pending question fixture");
  const accepted = await questionPersistence.answerAgentQuestion({
    ...scoped,
    answer,
    expectedPrompt: stored.question.question,
    context: stored.context,
    expectedCanvasRevision: stored.context.canvasRevision,
  });
  expect(accepted).toMatchObject({ runStatus: "running", needsContinuation: true, attempts: 0 });
  return accepted;
}

export function batchedQuestions(hasPaidSibling: boolean) {
  const format = {
    id: "ask-format",
    name: "ask_user",
    input: {
      kind: "single",
      prompt: "Which format?",
      options: ["Postcard", "Poster"],
    },
  };
  const theme = {
    id: "ask-theme",
    name: "ask_user",
    input: { kind: "text", prompt: "Which theme?" },
  };
  const premature = {
    id: "premature-image",
    name: "generate_image",
    input: { prompt: "An image before answering." },
  };
  const authorized = {
    id: "answered-image",
    name: "generate_image",
    input: { prompt: "A postcard about an evening orchard." },
  };
  const respond: ModelResponder = (step, prompt) => {
    if (step === 0) return hasPaidSibling ? [premature, format, theme] : [format, theme];
    expect(step).toBe(1);
    const messages = JSON.parse(prompt) as Array<{
      content: Array<{ type: string; toolCallId?: string }>;
    }>;
    const results = messages
      .flatMap(({ content }) => content)
      .filter(({ type }) => type === "tool-result");
    expect(JSON.stringify(results.find(({ toolCallId }) => toolCallId === format.id))).toContain(
      "Postcard",
    );
    expect(JSON.stringify(results.find(({ toolCallId }) => toolCallId === theme.id))).toContain(
      "Evening Orchard",
    );
    return hasPaidSibling ? authorized : "Evening Orchard postcard.";
  };
  return { format, theme, authorized, respond };
}
