import { randomUUID } from "node:crypto";
import { MAX_UPLOAD_SIZE } from "@repo/shared";
import {
  ApimartApiError,
  defaultProviderFetch,
  fetchWithTimeout,
  type ProviderFetch,
  readTimedResponseJson,
} from "./apimart-provider-http";
import { uploadToR2 } from "./r2";

const DEFAULT_BASE_URL = "https://api.apimart.ai";
const LAB_TIMEOUT_MS = 4 * 60 * 1000;

export const LAYER_AGENT_MODELS = ["gpt-5.6-luna", "gpt-5.6-terra", "gpt-5.6-sol"] as const;

export type LayerAgentModel = (typeof LAYER_AGENT_MODELS)[number];
export type LayerAgentStrategy = "separate-calls" | "sprite-sheet";

export const DEFAULT_LAYER_AGENT_PROMPTS: Record<LayerAgentStrategy, string> = {
  "separate-calls": `Analyze the supplied flattened image and reconstruct it as independently movable visual layers.

First identify the background and the distinct foreground elements. Then use the image generation tool once for every final layer, so the response contains a separate image_generation_call for each layer. Do not combine layers into a collage or sprite sheet.

Requirements:
- Generate the clean completed background first, with foreground objects removed and occluded areas plausibly restored.
- Generate one image per foreground element after that.
- Each foreground image must show exactly one complete isolated element on a pure #00ff00 background.
- Preserve the source style, identity, pose, materials, perspective, lighting, relative scale, and orientation.
- No labels, frames, captions, shadows outside an object, or unrelated content.
- Return no explanatory prose until all layer images have been generated.`,
  "sprite-sheet": `Analyze the supplied flattened image and reconstruct its editable visual elements.

Use the image generation tool exactly once. Generate one clean sprite sheet on a pure #00ff00 background containing 3–6 independently usable foreground elements from the source image. Arrange the complete elements left-to-right and top-to-bottom with generous green spacing. Preserve source style, identity, materials, perspective, lighting, relative scale, and orientation.

Do not include the original composition, background scenery, labels, frames, captions, crop fragments, or objects touching each other. Redraw each element as a clean standalone asset rather than pasting source-image rectangles.`,
};

type ResponsesOutputItem = {
  id?: unknown;
  type?: unknown;
  status?: unknown;
  result?: unknown;
  revised_prompt?: unknown;
  content?: unknown;
};

type ResponsesBody = {
  id?: unknown;
  status?: unknown;
  error?: unknown;
  output?: unknown;
  usage?: unknown;
};

export type LayerAgentLabResult = {
  responseId: string | null;
  status: string | null;
  model: LayerAgentModel;
  strategy: LayerAgentStrategy;
  durationMs: number;
  images: Array<{
    id: string;
    dataUrl: string;
    revisedPrompt: string | null;
    status: string | null;
    base64Chars: number;
  }>;
  messages: string[];
  outputItems: Array<{
    type: string;
    status: string | null;
    hasImageResult: boolean;
  }>;
  usage: unknown;
};

export type RunLayerAgentLabOptions = {
  apiKey: string;
  baseUrl?: string;
  model: LayerAgentModel;
  strategy: LayerAgentStrategy;
  imageUrl: string;
  prompt: string;
  quality?: "low" | "medium" | "high";
  fetch?: ProviderFetch;
};

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function getOutputItems(body: ResponsesBody): ResponsesOutputItem[] {
  return Array.isArray(body.output) ? (body.output as ResponsesOutputItem[]) : [];
}

function getMessages(items: ResponsesOutputItem[]): string[] {
  return items.flatMap((item) => {
    if (item.type !== "message" || !Array.isArray(item.content)) return [];
    return item.content.flatMap((content) => {
      if (
        typeof content === "object" &&
        content !== null &&
        (content as { type?: unknown }).type === "output_text"
      ) {
        const text = asString((content as { text?: unknown }).text);
        return text ? [text] : [];
      }
      return [];
    });
  });
}

export function buildLayerAgentResponsesBody(options: RunLayerAgentLabOptions) {
  return {
    model: options.model,
    input: [
      {
        role: "user",
        content: [
          { type: "input_text", text: options.prompt },
          { type: "input_image", image_url: options.imageUrl },
        ],
      },
    ],
    tools: [
      {
        type: "image_generation",
        action: "auto",
        quality: options.quality ?? "low",
        size: "1024x1024",
        output_format: "png",
      },
    ],
  };
}

export function parseLayerAgentResponse(
  body: ResponsesBody,
  context: Pick<RunLayerAgentLabOptions, "model" | "strategy"> & { durationMs: number },
): LayerAgentLabResult {
  if (body.error) {
    const message =
      typeof body.error === "object" &&
      body.error !== null &&
      typeof (body.error as { message?: unknown }).message === "string"
        ? (body.error as { message: string }).message
        : "APIMart Responses API returned an error";
    throw new ApimartApiError(message);
  }

  const items = getOutputItems(body);
  const images = items.flatMap((item, index) => {
    if (item.type !== "image_generation_call" || typeof item.result !== "string") return [];
    return [
      {
        id: asString(item.id) ?? `image-call-${index + 1}`,
        dataUrl: `data:image/png;base64,${item.result}`,
        revisedPrompt: asString(item.revised_prompt),
        status: asString(item.status),
        base64Chars: item.result.length,
      },
    ];
  });

  return {
    responseId: asString(body.id),
    status: asString(body.status),
    model: context.model,
    strategy: context.strategy,
    durationMs: context.durationMs,
    images,
    messages: getMessages(items),
    outputItems: items.map((item) => ({
      type: asString(item.type) ?? "unknown",
      status: asString(item.status),
      hasImageResult: item.type === "image_generation_call" && typeof item.result === "string",
    })),
    usage: body.usage ?? null,
  };
}

export async function runLayerAgentLab(options: RunLayerAgentLabOptions) {
  const startedAt = Date.now();
  const deadlineMs = startedAt + LAB_TIMEOUT_MS;
  const budget = {
    requestTimeoutMs: LAB_TIMEOUT_MS,
    deadlineMs,
    label: "APIMart GPT-5.6 layer agent lab",
  };
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  const timed = await fetchWithTimeout(
    options.fetch ?? defaultProviderFetch,
    `${baseUrl}/v1/responses`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(buildLayerAgentResponsesBody(options)),
    },
    budget,
  );
  const body = (await readTimedResponseJson(timed, budget)) as ResponsesBody;
  if (!timed.response.ok) {
    const message =
      typeof body === "object" &&
      body !== null &&
      typeof (body as { message?: unknown }).message === "string"
        ? (body as { message: string }).message
        : `APIMart Responses API failed with HTTP ${timed.response.status}`;
    throw new ApimartApiError(message, timed.response.status);
  }

  const parsed = parseLayerAgentResponse(body, {
    model: options.model,
    strategy: options.strategy,
    durationMs: Date.now() - startedAt,
  });
  const images = await Promise.all(
    parsed.images.map(async ({ dataUrl, base64Chars, ...image }) => {
      if (base64Chars > Math.ceil(MAX_UPLOAD_SIZE / 3) * 4)
        throw new Error("Lab image exceeds upload limit");
      const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
      const stored = await uploadToR2({
        key: `generation-staging/labs/${randomUUID()}.png`,
        data: bytes,
        contentType: "image/png",
      });
      return { ...image, imageUrl: stored.url, fileSize: stored.size };
    }),
  );
  return { ...parsed, images };
}
