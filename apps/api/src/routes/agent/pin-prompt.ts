import {
  type AgentMessagePin,
  type AgentMessageSegment,
  agentPinPixel,
  mediaKeyFromUrl,
  mediaReferenceSchema,
} from "@repo/shared";
import type { AgentModelContentBlock } from "../../lib/agent-model/types";
import type { AgentImagePinContext, AgentPinPromptContext } from "./image-pins";

/** Match a verified pin to the original canvas instance or the original attachment. */
export function pinMatchesBase(pin: AgentMessagePin, resourceKey: string, shapeId?: string) {
  return pin.source?.resourceKey === resourceKey && pin.image.shapeId === shapeId;
}

const EARLIER_PIN =
  /\b(?:(?:I|we|you) (?:previously )?(?:pinned|marked|clicked|tapped)|pinned (?:area|spot|point|location|part|region|image)|(?:the|my|previous|earlier|same) pins?|pins?\s*#?\d+)\b|图钉|圖釘|(?:我|刚才|之前|上次|剛才).{0,4}(?:点的|點的|标的|標的|标记的|標記的)|(?:标记|標記|标注|標註)(?:处|處|点|點|位置)/iu;
const KEEP_LOCATION =
  /\b(?:unchanged|untouched|as[ -]is|alone|ignore|skip|avoid|do not|don't)\b|保持原样|保持原樣|(?:不要|不用|别|別)(?:改|动|動|管)|不变|不變|忽略/iu;

export function refersToEarlierPin(message: string) {
  return message
    .split(/[.,;!?，。；！？\n]|\b(?:but|and)\b/iu)
    .some((clause) => EARLIER_PIN.test(clause) && !KEEP_LOCATION.test(clause));
}

/** A steering message replaces the original edit instructions, just like a later chat turn. */
export function pinsForEdit(ctx: {
  imagePins?: AgentImagePinContext;
  userMessage?: string;
  currentEditRequest?: string;
}) {
  const pins = ctx.imagePins;
  if (!pins?.pins.length) return undefined;
  if (!pins.carried && ctx.currentEditRequest === undefined) return pins;
  const message = ctx.currentEditRequest ?? ctx.userMessage ?? "";
  if (!refersToEarlierPin(message)) return undefined;
  // A numbered follow-up can name one point in a set spanning several images.
  const numbers = new Set<number>();
  for (const match of message.matchAll(
    /(?:\bpins?\b|图钉|圖釘)\s*#?\s*(\d+(?:\s*(?:,\s*(?:and\s+)?|and\s+|&|、|，|和|及)\s*#?\s*\d+)*)/giu,
  )) {
    for (const number of match[1].match(/\d+/gu) ?? []) numbers.add(Number(number));
  }
  const referenced = numbers.size ? pins.pins.filter((pin) => numbers.has(pin.number)) : pins.pins;
  return { carried: true, pins: referenced };
}

function percent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function pinLine(pin: AgentMessagePin) {
  const pixel = pin.source ? agentPinPixel(pin, pin.source) : undefined;
  const instruction = pin.note ? JSON.stringify(pin.note) : "none (read the message text)";
  const objectTag = pin.objectLabel ? `; detected object: ${JSON.stringify(pin.objectLabel)}` : "";
  const areaTag = pin.area
    ? `; box: (${percent(pin.area.x1)}, ${percent(pin.area.y1)})-(${percent(pin.area.x2)}, ${percent(pin.area.y2)})`
    : "";
  return `- Pin ${pin.number}: x=${pin.x.toFixed(4)}, y=${pin.y.toFixed(4)}${
    pixel ? ` -> source pixel (${pixel.x}, ${pixel.y})` : ""
  }${areaTag}${objectTag}; instruction: ${instruction}`;
}

const PIN_RULES = [
  "Each pin's instruction applies only at its own point; never move one pin's instruction to another pin or another object.",
  "Markers exist only in the locator and close-up copies. The clean original is the artwork; never ask a generator to draw pins, numbers or rings unless the designer asks for a mark there.",
  "Before any credit-spending tool, decide what object each pin is on from the close-up. If a pin sits between objects, on an edge, or on background or empty surface, and neither its instruction nor the message names the target, ask exactly one ask_user question with kind=text, so the designer can answer in their own words, that names the nearby candidates, including the empty surface, and wait. Do not guess.",
  "For each requested edit, put that edit's pinned base first in referenceIds and set preserveReferenceId to its exact ID. Group changes on one base into the same edit. Use separate edits for separate pinned images when requested. Describe locations by position and object and keep other content unchanged unless the current message asks otherwise.",
].join("\n");

/** Structured pin context plus locator views for the current model turn. */
export function buildPinContextBlocks(
  context: AgentPinPromptContext,
  includedImages: Set<string>,
): AgentModelContentBlock[] {
  const blocks: AgentModelContentBlock[] = [
    {
      type: "text",
      text: context.carried
        ? "[Image pins from the designer's earlier message. These are locations only. Use the current request to decide which locations to use, what to change or preserve, and which image to edit. Earlier pin instructions belonged to their original turn. Coordinates are normalized to the upright original image (0-1, origin top-left).]"
        : "[Image pins placed by the designer with this message. Coordinates are normalized to the upright original image (0-1, origin top-left).]",
    },
  ];
  for (const image of context.images) {
    const pins = context.pins.filter(
      (pin) => pinMatchesBase(pin, image.resourceKey, image.shapeId) && pin.image.url === image.url,
    );
    blocks.push({
      type: "text",
      text: `Pinned image ${image.referenceId ? `id=${JSON.stringify(image.referenceId)}` : `label=${JSON.stringify(image.label)}`}${
        image.shapeId ? `, canvas shapeId=${image.shapeId}` : ""
      }, original ${image.width}x${image.height} px, sha256=${image.contentHash.slice(0, 16)}:\n${pins
        .map((pin) => pinLine(context.carried ? { ...pin, note: undefined } : pin))
        .join("\n")}`,
    });
    if (!includedImages.has(image.url)) {
      blocks.push({ type: "text", text: "Clean original (no markers):" });
      blocks.push({ type: "image", url: image.url });
      includedImages.add(image.url);
    }
    blocks.push({
      type: "text",
      text: "Locator copy of the same image: each ring is centered on the exact pin point and its tag shows the pin number.",
    });
    blocks.push({ type: "image", url: image.views.locatorDataUrl });
    for (const detail of image.views.details) {
      blocks.push({
        type: "text",
        text: `Close-up around pin ${detail.number}; the ring marks the exact point.`,
      });
      blocks.push({ type: "image", url: detail.dataUrl });
    }
  }
  blocks.push({ type: "text", text: `[Pin rules]\n${PIN_RULES}` });
  return blocks;
}

/** Persisted pins rendered as text so later turns can resolve "the spot I pinned". */
export function formatPinsHistorySegment(
  segment: Extract<AgentMessageSegment, { type: "pins" }>,
): string {
  const lines = segment.items.map((pin) => {
    const size = pin.source ? ` of ${pin.source.width}x${pin.source.height}` : "";
    return `${pinLine(pin)} (image ${pin.image.label ?? pin.image.url}${pin.image.shapeId ? `, shapeId=${pin.image.shapeId}` : ""}${size})`;
  });
  return `[User image pins] Original instructions for this historical turn.\n${lines.join("\n")}`;
}

/**
 * Exact pinned locations for the image generator, derived from verified pin data rather than
 * the agent model's paraphrase. Supporting inputs cannot contribute edit instructions.
 */
export function appendPinnedEditLocations(
  prompt: string,
  editBase: { url: string; shapeId?: string } | undefined,
  context: AgentImagePinContext | undefined,
) {
  if (!context?.pins.length || !editBase) return prompt;
  const key = mediaReferenceSchema.safeParse(editBase.url).success
    ? mediaKeyFromUrl(editBase.url)
    : null;
  if (!key) return prompt;
  const pins = context.pins.filter((pin) => pinMatchesBase(pin, key, editBase.shapeId));
  if (!pins.length) return prompt;
  const { width, height } = pins[0].source!;
  const lines = pins.map((pin) => {
    const pixel = agentPinPixel(pin, { width, height });
    const note = context.carried ? undefined : pin.note;
    return `${pin.number}. ${percent(pin.x)} from the left, ${percent(pin.y)} from the top (pixel ${pixel.x},${pixel.y})${note ? `: ${note}` : ""}`;
  });
  const instruction = context.carried
    ? "Use these coordinates only for locations referenced in the current request."
    : "Apply each pinned instruction only at its own location and keep everything else unchanged.";
  return `${prompt}\n\nPinned edit locations on input image 1 (${width}x${height} px):\n${lines.join("\n")}\n${instruction} Do not add pin markers, numbers or rings.`;
}

/** Diagnostic snapshots keep pin locator views as short placeholders instead of inline bytes. */
export function redactInlineImageBlocks<T extends { content: string | AgentModelContentBlock[] }>(
  messages: T[],
): T[] {
  return messages.map((message) =>
    typeof message.content === "string"
      ? message
      : {
          ...message,
          content: message.content.map((block) =>
            block.type === "image" && block.url.startsWith("data:")
              ? { ...block, url: `data:redacted;bytes=${block.url.length}` }
              : block,
          ),
        },
  );
}
