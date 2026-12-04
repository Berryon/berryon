/**
 * Touch Edit Point Recognition Route
 * POST /api/ai-images/recognize-point
 *
 * Identifies the visual object at a clicked point (or drawn area) on a canvas image
 * using the configured vision model via native tool calling, returning the primary
 * object label and up to 4 candidate labels + bounding boxes for the Touch Edit picker.
 */

import { zValidator } from "@hono/zod-validator";
import { MAX_UPLOAD_SIZE, recognizePointResponseSchema, recognizePointSchema } from "@repo/shared";
import { Hono } from "hono";
import { env } from "../../env";
import { createAgentModelAdapter } from "../../lib/agent-model/factory";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { assertMediaResourceAccess, mediaResourceKey } from "../../lib/media-resource-access";
import { getSessionOrMock } from "../../lib/mock-session";
import { readR2Bytes } from "../../lib/r2";
import { err, errors, ok } from "../../lib/response";
import { renderPinLocatorViews } from "../agent/pin-locator";
import { checkAIRateLimit } from "./helpers";
import { normalizeRecognizeToolInput } from "./recognize-point-utils";

const RECOGNIZE_TIMEOUT_MS = 10_000;

const REPORT_OBJECTS_TOOL_NAME = "report_detected_objects";

const REPORT_OBJECTS_TOOL = {
  name: REPORT_OBJECTS_TOOL_NAME,
  description:
    "Report the visual object directly under the marked point (or inside the marked box) plus up to 3 nearby or enclosing candidate objects.",
  inputSchema: {
    type: "object" as const,
    additionalProperties: false,
    required: ["primaryLabel", "candidates"],
    properties: {
      primaryLabel: {
        type: "string",
        description:
          "Concise 1-4 word name of the exact object under marker #1 (e.g. 'white ceramic mug', 'denim jacket', 'headline text'). Match the requested language.",
      },
      candidates: {
        type: "array",
        maxItems: 4,
        description:
          "Ordered list starting with the primary object, followed by closely related/enclosing/nearby parts (e.g. ['hoodie', 'person', 'sleeve']).",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["label"],
          properties: {
            label: { type: "string" },
            bbox: {
              type: "object",
              additionalProperties: false,
              required: ["x", "y", "width", "height"],
              properties: {
                x: { type: "number", minimum: 0, maximum: 1 },
                y: { type: "number", minimum: 0, maximum: 1 },
                width: { type: "number", minimum: 0.01, maximum: 1 },
                height: { type: "number", minimum: 0.01, maximum: 1 },
              },
            },
          },
        },
      },
    },
  },
};

function resolveVisionProtocol(): "openai-responses" | "anthropic-messages" | null {
  const configured = env.AGENT_MODEL_PROTOCOL ?? "openai-responses";
  if (configured === "openai-responses") {
    if (env.DEEPSEEK_API_KEY) return "openai-responses";
    if (env.ANTHROPIC_API_KEY) return "anthropic-messages";
    return null;
  }
  if (env.ANTHROPIC_API_KEY) return "anthropic-messages";
  if (env.DEEPSEEK_API_KEY) return "openai-responses";
  return null;
}

const recognizePointRoute = new Hono().post(
  "/",
  zValidator("json", recognizePointSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const rateLimitError = checkAIRateLimit(c, session.user.id);
    if (rateLimitError) return rateLimitError;

    const data = c.req.valid("json");

    try {
      await assertMediaResourceAccess(session.user.id, [data.imageUrl]);
    } catch (error) {
      if (error instanceof GenerationTaskSubmissionError) {
        return err(c, error.status, error.message, error.code);
      }
      return errors.forbidden(c, "Media resource is not accessible");
    }

    const visionProtocol = resolveVisionProtocol();
    if (!visionProtocol) {
      return ok(
        c,
        recognizePointResponseSchema.parse({
          objectLabel: null,
          candidates: [],
          source: "fallback",
        }),
      );
    }

    try {
      const resourceKey = mediaResourceKey(data.imageUrl);
      const imageBytes = await readR2Bytes(resourceKey, MAX_UPLOAD_SIZE);
      const views = await renderPinLocatorViews(imageBytes, [{ number: 1, x: data.x, y: data.y }], {
        maxDetails: 1,
      });

      const isZh = (data.locale ?? "").toLowerCase().startsWith("zh");
      const languageRule = isZh
        ? "Return concise Simplified Chinese labels (2-6 characters, e.g. 人物, 白色越野车, 外套, 标题文字)."
        : "Return concise English labels (1-3 words, e.g. person, white truck, vest, headline text).";
      const areaNote = data.area
        ? `The designer selected a box from (${(data.area.x1 * 100).toFixed(1)}%, ${(data.area.y1 * 100).toFixed(1)}%) to (${(data.area.x2 * 100).toFixed(1)}%, ${(data.area.y2 * 100).toFixed(1)}%).`
        : `The designer clicked point (${(data.x * 100).toFixed(1)}%, ${(data.y * 100).toFixed(1)}%).`;

      const adapter = createAgentModelAdapter({
        AGENT_MODEL_PROTOCOL: visionProtocol,
        AGENT_MODEL_PROVIDER: env.AGENT_MODEL_PROVIDER,
        ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY,
        ANTHROPIC_BASE_URL: env.ANTHROPIC_BASE_URL,
        ANTHROPIC_MODEL: env.ANTHROPIC_MODEL,
        DEEPSEEK_API_KEY: env.DEEPSEEK_API_KEY,
      });

      const modelSession = adapter.createSession({
        system: [
          {
            text: `You identify visual objects under a designer's cursor mark in an image. ${languageRule} Always call ${REPORT_OBJECTS_TOOL_NAME} once with the most specific object under marker #1 plus up to 3 alternative/parent/nearby objects and approximate normalized bounding boxes (0..1).`,
          },
        ],
        initialMessages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `${areaNote} Image 1 shows the full image with marker #1. Image 2 is a close-up around marker #1. Identify what marker #1 points to.`,
              },
              { type: "image", url: views.locatorDataUrl },
              ...(views.details[0]
                ? [{ type: "image" as const, url: views.details[0].dataUrl }]
                : []),
            ],
          },
        ],
        tools: [REPORT_OBJECTS_TOOL],
        maxOutputTokens: 256,
        disableParallelToolCalls: true,
        requiredToolName: REPORT_OBJECTS_TOOL_NAME,
      });

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), RECOGNIZE_TIMEOUT_MS);
      try {
        const turn = modelSession.streamTurn({ signal: controller.signal });
        for await (const _delta of turn) {
          // Consume stream until completion.
        }
        const completion = await turn.final();
        const toolCall = completion.toolCalls.find(
          (call) => call.name === REPORT_OBJECTS_TOOL_NAME,
        );
        const normalized = normalizeRecognizeToolInput(toolCall?.input);
        return ok(
          c,
          recognizePointResponseSchema.parse({
            objectLabel: normalized.objectLabel,
            candidates: normalized.candidates,
            source: normalized.objectLabel ? "vision" : "fallback",
          }),
        );
      } finally {
        clearTimeout(timeout);
      }
    } catch (error) {
      console.warn("[recognize-point] Vision lookup fell back cleanly", {
        error: error instanceof Error ? error.message : String(error),
      });
      return ok(
        c,
        recognizePointResponseSchema.parse({
          objectLabel: null,
          candidates: [],
          source: "fallback",
        }),
      );
    }
  },
);

export default recognizePointRoute;
