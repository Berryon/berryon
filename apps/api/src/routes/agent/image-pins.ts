import { createHash } from "node:crypto";
import {
  type AgentComposerPin,
  type AgentContextInput,
  type AgentMessagePin,
  type AgentMessageSegment,
  agentMessagePinsSegmentSchema,
  MAX_UPLOAD_SIZE,
} from "@repo/shared";
import { accessibleMediaResourceKeys, mediaResourceKey } from "../../lib/media-resource-access";
import { readR2Bytes } from "../../lib/r2";
import { type PinLocatorViews, renderPinLocatorViews } from "./pin-locator";
import { refersToEarlierPin } from "./pin-prompt";
import type { AgentChatHistoryMessage } from "./prompt-messages";

const MAX_DETAIL_VIEWS = 6;
/** Look back this many user turns when the designer refers to an earlier pin. */
const CARRIED_PIN_USER_TURNS = 3;

export class ImagePinError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 409,
    readonly code: string,
  ) {
    super(message);
  }
}

/** Serializable pin state carried by the runtime, question checkpoints and tool handlers. */
export interface AgentImagePinContext {
  carried: boolean;
  pins: AgentMessagePin[];
}

export interface ResolvedPinImage {
  url: string;
  referenceId?: string;
  label: string;
  shapeId?: string;
  resourceKey: string;
  contentHash: string;
  width: number;
  height: number;
  views: Omit<PinLocatorViews, "width" | "height">;
}

export interface AgentPinPromptContext {
  carried: boolean;
  pins: AgentMessagePin[];
  images: ResolvedPinImage[];
}

export interface ImagePinDeps {
  accessibleKeys: (userId: string, keys: readonly string[]) => Promise<Set<string>>;
  readBytes: (key: string) => Promise<Buffer>;
  render: typeof renderPinLocatorViews;
}

const defaultDeps: ImagePinDeps = {
  accessibleKeys: accessibleMediaResourceKeys,
  readBytes: (key) => readR2Bytes(key, MAX_UPLOAD_SIZE),
  render: renderPinLocatorViews,
};

export function pinImageKey(image: AgentComposerPin["image"]) {
  return JSON.stringify([image.shapeId, image.url]);
}

function safeResourceKey(url: string) {
  try {
    return mediaResourceKey(url);
  } catch {
    return undefined;
  }
}

function assertLiveShape(pin: AgentComposerPin, key: string, canvasContext?: AgentContextInput) {
  const shapeId = pin.image.shapeId;
  if (!shapeId || !canvasContext) return;
  const shape = canvasContext.shapes.find((item) => item.id === shapeId);
  const assetUrl = shape?.props?.assetUrl;
  if (
    shape?.type !== "image" ||
    typeof assetUrl !== "string" ||
    safeResourceKey(assetUrl) !== key
  ) {
    throw new ImagePinError(
      "The pinned image changed on the canvas. Place the pins again.",
      409,
      "PIN_IMAGE_CHANGED",
    );
  }
}

/**
 * Verify pins against images this user may use, bind them to the exact resource version and
 * render model-only locator views. Pins whose image moved, changed or is not accessible fail.
 */
export async function resolveImagePins(
  input: {
    userId: string;
    pins: AgentComposerPin[];
    canvasContext?: AgentContextInput;
    referenceIds?: ReadonlyMap<string, string>;
    expectedSources?: ReadonlyMap<string, AgentMessagePin["source"]>;
  },
  deps: ImagePinDeps = defaultDeps,
): Promise<{ pins: AgentMessagePin[]; images: ResolvedPinImage[] }> {
  const groups = new Map<string, AgentComposerPin[]>();
  for (const pin of input.pins) {
    const group = groups.get(pinImageKey(pin.image)) ?? [];
    group.push(pin);
    groups.set(pinImageKey(pin.image), group);
  }
  const keys = new Map<string, string>();
  for (const [groupKey, group] of groups) {
    const key = safeResourceKey(group[0].image.url);
    if (!key)
      throw new ImagePinError(
        "Pins must reference an uploaded image",
        400,
        "PIN_IMAGE_REUPLOAD_REQUIRED",
      );
    keys.set(groupKey, key);
  }
  const permitted = await deps.accessibleKeys(input.userId, [...new Set(keys.values())]);
  if ([...keys.values()].some((key) => !permitted.has(key)))
    throw new ImagePinError(
      "Pinned images must be confirmed resources accessible to this account",
      403,
      "PIN_IMAGE_FORBIDDEN",
    );

  const groupEntries = [...groups.entries()];
  for (const [groupKey, group] of groupEntries) {
    const key = keys.get(groupKey)!;
    for (const pin of group) assertLiveShape(pin, key, input.canvasContext);
  }
  const resolvedGroups = new Array<{
    groupKey: string;
    source: NonNullable<AgentMessagePin["source"]>;
    image: ResolvedPinImage;
  }>(groupEntries.length);
  const pinConcurrency = Math.max(1, Math.min(2, groupEntries.length));
  let nextGroupIndex = 0;
  await Promise.all(
    Array.from({ length: pinConcurrency }, async () => {
      while (true) {
        const slot = nextGroupIndex;
        nextGroupIndex += 1;
        const entry = groupEntries[slot];
        if (!entry) return;
        const [groupKey, group] = entry;
        const key = keys.get(groupKey)!;
        const bytes = await deps.readBytes(key);
        const contentHash = createHash("sha256").update(bytes).digest("hex");
        const expected = input.expectedSources?.get(groupKey);
        if (expected && expected.contentHash !== contentHash)
          throw new ImagePinError(
            "The pinned image version is no longer available",
            409,
            "PIN_IMAGE_CHANGED",
          );
        const { width, height, ...views } = await deps.render(
          bytes,
          group.map((pin) => ({ number: pin.number, x: pin.x, y: pin.y })),
          { maxDetails: MAX_DETAIL_VIEWS },
        );
        const first = group[0];
        resolvedGroups[slot] = {
          groupKey,
          source: { resourceKey: key, contentHash, width, height },
          image: {
            url: first.image.url,
            referenceId: input.referenceIds?.get(groupKey) ?? first.image.shapeId,
            label: first.image.label ?? "Pinned image",
            ...(first.image.shapeId ? { shapeId: first.image.shapeId } : {}),
            resourceKey: key,
            contentHash,
            width,
            height,
            views,
          },
        };
      }
    }),
  );
  const images: ResolvedPinImage[] = [];
  const sources = new Map<string, NonNullable<AgentMessagePin["source"]>>();
  for (const item of resolvedGroups) {
    sources.set(item.groupKey, item.source);
    images.push(item.image);
  }
  const pins = input.pins.map((pin) => ({ ...pin, source: sources.get(pinImageKey(pin.image)) }));
  return { pins: agentMessagePinsSegmentSchema.parse({ type: "pins", items: pins }).items, images };
}

/** Exact references from this message. Duplicate canvas instances may share a URL. */
export function messageReferenceIds(content: AgentMessageSegment[]) {
  const ids = new Map<string, string>();
  for (const segment of content) {
    if (segment.type !== "references") continue;
    for (const item of segment.items) {
      if (!item.url) continue;
      const shapeId = item.shapeId ?? /^(?:composer:)?canvas-(shape:.+)$/.exec(item.id)?.[1];
      const key = pinImageKey({ url: item.url, shapeId });
      if (!ids.has(key)) ids.set(key, item.id);
    }
  }
  return ids;
}

/** Most recent pinned user message within the carry window, oldest history first. */
export function findCarriedPins(history: AgentChatHistoryMessage[]) {
  let userTurns = 0;
  for (let index = history.length - 1; index >= 0; index--) {
    const message = history[index];
    if (message.role !== "user") continue;
    userTurns += 1;
    if (userTurns > CARRIED_PIN_USER_TURNS) return undefined;
    if (!Array.isArray(message.content)) continue;
    const segment = message.content.find((item) => item.type === "pins");
    if (segment?.type === "pins") return { pins: segment.items, content: message.content };
  }
  return undefined;
}

/**
 * Prepare the current message's pins, or re-open the latest earlier pin set so follow-ups such
 * as "the spot I pinned" keep the same binding. Earlier pins that can no longer be verified are
 * dropped silently; current pins that fail verification reject the request.
 */
export async function prepareMessagePins(
  input: {
    userId: string;
    currentPins?: AgentComposerPin[];
    persistedContent: AgentMessageSegment[];
    chatHistory: AgentChatHistoryMessage[];
    canvasContext: AgentContextInput;
  },
  deps: ImagePinDeps = defaultDeps,
): Promise<{
  persistedContent: AgentMessageSegment[];
  prompt?: AgentPinPromptContext;
  runtime?: AgentImagePinContext;
}> {
  if (input.currentPins?.length) {
    const resolved = await resolveImagePins(
      {
        userId: input.userId,
        pins: input.currentPins,
        canvasContext: input.canvasContext,
        referenceIds: messageReferenceIds(input.persistedContent),
      },
      deps,
    );
    return {
      persistedContent: input.persistedContent.map((segment) =>
        segment.type === "pins" ? { type: "pins", items: resolved.pins } : segment,
      ),
      prompt: { carried: false, ...resolved },
      runtime: { carried: false, pins: resolved.pins },
    };
  }
  const text = input.persistedContent
    .flatMap((segment) => (segment.type === "text" ? [segment.content] : []))
    .join("");
  if (!refersToEarlierPin(text)) return { persistedContent: input.persistedContent };
  const carried = findCarriedPins(input.chatHistory);
  if (!carried) return { persistedContent: input.persistedContent };
  try {
    const resolved = await resolveImagePins(
      {
        userId: input.userId,
        pins: carried.pins.map(({ source: _source, note: _oldInstruction, ...pin }) => pin),
        canvasContext: input.canvasContext,
        referenceIds: messageReferenceIds(carried.content),
        expectedSources: new Map(carried.pins.map((pin) => [pinImageKey(pin.image), pin.source])),
      },
      deps,
    );
    return {
      persistedContent: input.persistedContent,
      prompt: {
        carried: true,
        ...resolved,
        // A newer selection may shadow an earlier composer alias for the same resource.
        images: resolved.images.map((image) => ({
          ...image,
          referenceId: image.shapeId ?? image.referenceId,
        })),
      },
      runtime: { carried: true, pins: resolved.pins },
    };
  } catch {
    return { persistedContent: input.persistedContent };
  }
}
