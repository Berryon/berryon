import type { AgentContextInput } from "@repo/shared";
import { wrapLanguageModel } from "ai";
import { inlineImageErrorMiddleware } from "../../lib/agent-model/remote-image-retry";
import type { AgentModelSessionRequest } from "../../lib/agent-model/types";
import {
  type AgentImagePinContext,
  type ImagePinDeps,
  ImagePinError,
  pinImageKey,
  type ResolvedPinImage,
  resolveImagePins,
} from "./image-pins";
import type { MastraAgentLanguageModel } from "./mastra-model";

function referencePrefix(runId: string) {
  return `[Berryon pin view ${runId}/`;
}

function viewData(runId: string, images: ResolvedPinImage[]) {
  const views = new Map<string, string>();
  for (const [index, { views: image }] of images.entries()) {
    const prefix = referencePrefix(runId) + index;
    views.set(`${prefix}/locator]`, image.locatorDataUrl);
    for (const detail of image.details)
      views.set(`${prefix}/pin-${detail.number}]`, detail.dataUrl);
  }
  return views;
}

/** Only the provider sees the JPEGs. Mastra's messages, recovery and snapshots use run-scoped references. */
export function modelWithImageViews(
  model: MastraAgentLanguageModel,
  views: Map<string, string>,
): MastraAgentLanguageModel {
  return wrapLanguageModel({
    model,
    middleware: [
      inlineImageErrorMiddleware,
      {
        transformParams: async ({ params }) => ({
          ...params,
          prompt: params.prompt.map((message) => {
            if (message.role !== "user") return message;
            return {
              ...message,
              content: message.content.map((part) => {
                const url = part.type === "text" && views.get(part.text);
                if (!url) return part;
                return {
                  type: "file" as const,
                  mediaType: "image/jpeg",
                  data: {
                    type: "data" as const,
                    data: url.slice("data:image/jpeg;base64,".length),
                  },
                };
              }),
            };
          }),
        }),
        // Providers may return a copy of their serialized HTTP request to Mastra.
        wrapStream: async ({ doStream }) => ({ ...(await doStream()), request: undefined }),
        wrapGenerate: async ({ doGenerate }) => ({ ...(await doGenerate()), request: undefined }),
      },
    ],
  });
}

export function preparePinModelViews(
  model: MastraAgentLanguageModel,
  request: AgentModelSessionRequest,
  runId: string,
  images: ResolvedPinImage[],
): { model: MastraAgentLanguageModel; request: AgentModelSessionRequest } {
  const views = viewData(runId, images);
  const references = new Map(Array.from(views, ([reference, url]) => [url, reference]));
  return {
    model: modelWithImageViews(model, views),
    request: {
      ...request,
      initialMessages: request.initialMessages.map((message) => {
        if (typeof message.content === "string") return message;
        return {
          ...message,
          content: message.content.map((block) => {
            const reference = block.type === "image" && references.get(block.url);
            return reference ? { type: "text" as const, text: reference } : block;
          }),
        };
      }),
    },
  };
}

/** Rebuild from the authorized, hash-bound original after a restart or a user answer. */
export async function restorePinModelViews(
  model: MastraAgentLanguageModel,
  context: {
    runId: string;
    userId: string;
    imagePins?: AgentImagePinContext;
    request: AgentModelSessionRequest;
    canvasContext: AgentContextInput;
  },
  deps?: ImagePinDeps,
): Promise<MastraAgentLanguageModel> {
  const prefix = referencePrefix(context.runId);
  const refs = context.request.initialMessages.flatMap((message) =>
    typeof message.content === "string"
      ? []
      : message.content.flatMap((part) =>
          part.type === "text" && part.text.startsWith(prefix) ? [part.text] : [],
        ),
  );
  if (!refs.length) return model;
  const pins = context.imagePins?.pins ?? [];
  const unavailable = () =>
    new ImagePinError("The pinned image version is no longer available", 409, "PIN_IMAGE_CHANGED");
  if (!pins.length || pins.some((pin) => !pin.source)) throw unavailable();
  const resolved = await resolveImagePins(
    {
      userId: context.userId,
      canvasContext: context.canvasContext,
      pins,
      expectedSources: new Map(pins.map((pin) => [pinImageKey(pin.image), pin.source])),
    },
    deps,
  );
  const views = viewData(context.runId, resolved.images);
  if (refs.some((ref) => !views.has(ref))) throw unavailable();
  return modelWithImageViews(model, views);
}
