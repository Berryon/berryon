import { z } from "zod";
import { mediaReferenceSchema } from "./media-reference";

/**
 * Image pins: points a designer places on an image, each with its own instruction.
 * Coordinates are normalized to the upright original image (EXIF orientation applied),
 * origin top-left, so they survive canvas zoom, pan, crop, scale and rotation.
 * Pins carry resource references only, never image bytes.
 */
export const MAX_AGENT_MESSAGE_PINS = 8;
export const MAX_AGENT_PINNED_IMAGES = 4;
export const MAX_AGENT_PIN_NOTE_LENGTH = 500;

const unitCoordinateSchema = z.number().finite().min(0).max(1);

export const agentPinImageSchema = z.strictObject({
  /** Canonical uploaded or generated media resource URL of the original image. */
  url: mediaReferenceSchema,
  /** Canvas shape the pin was placed on, when it came from the canvas. */
  shapeId: z.string().min(1).max(500).optional(),
  label: z.string().trim().min(1).max(120).optional(),
});

export const agentPinAreaSchema = z.strictObject({
  x1: unitCoordinateSchema,
  y1: unitCoordinateSchema,
  x2: unitCoordinateSchema,
  y2: unitCoordinateSchema,
});

export const agentComposerPinSchema = z.strictObject({
  id: z.string().trim().min(1).max(64),
  number: z.number().int().min(1).max(MAX_AGENT_MESSAGE_PINS),
  image: agentPinImageSchema,
  x: unitCoordinateSchema,
  y: unitCoordinateSchema,
  area: agentPinAreaSchema.optional(),
  objectLabel: z.string().trim().max(80).optional(),
  note: z.string().trim().max(MAX_AGENT_PIN_NOTE_LENGTH).optional(),
});

/** Server-verified identity of the pinned resource version. */
export const agentPinSourceSchema = z.strictObject({
  resourceKey: z.string().min(1).max(1024),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const agentMessagePinSchema = agentComposerPinSchema.extend({
  /** Present on every server-persisted pin; absent only on optimistic client echoes. */
  source: agentPinSourceSchema.optional(),
});

function pinImageKey(pin: { image: { url: string; shapeId?: string } }) {
  return `${pin.image.shapeId ?? ""}|${pin.image.url}`;
}

function refinePinList(
  pins: ReadonlyArray<{ id: string; number: number; image: { url: string; shapeId?: string } }>,
  context: z.RefinementCtx,
) {
  const ids = new Set<string>();
  for (const [index, pin] of pins.entries()) {
    if (ids.has(pin.id)) {
      context.addIssue({ code: "custom", message: "Pin ids must be unique", path: [index, "id"] });
    }
    ids.add(pin.id);
    if (pin.number !== index + 1) {
      context.addIssue({
        code: "custom",
        message: "Pins must be numbered 1..n in order",
        path: [index, "number"],
      });
    }
  }
  if (new Set(pins.map(pinImageKey)).size > MAX_AGENT_PINNED_IMAGES) {
    context.addIssue({
      code: "custom",
      message: `Pins can reference at most ${MAX_AGENT_PINNED_IMAGES} images per message`,
    });
  }
}

export const agentComposerPinsSegmentSchema = z.object({
  type: z.literal("pins"),
  items: z
    .array(agentComposerPinSchema)
    .min(1)
    .max(MAX_AGENT_MESSAGE_PINS)
    .superRefine(refinePinList),
});

export const agentMessagePinsSegmentSchema = z.object({
  type: z.literal("pins"),
  items: z
    .array(agentMessagePinSchema)
    .min(1)
    .max(MAX_AGENT_MESSAGE_PINS)
    .superRefine(refinePinList),
});

export type AgentPinImage = z.infer<typeof agentPinImageSchema>;
export type AgentComposerPin = z.infer<typeof agentComposerPinSchema>;
export type AgentPinSource = z.infer<typeof agentPinSourceSchema>;
export type AgentMessagePin = z.infer<typeof agentMessagePinSchema>;
export type AgentComposerPinsSegment = z.infer<typeof agentComposerPinsSegmentSchema>;
export type AgentMessagePinsSegment = z.infer<typeof agentMessagePinsSegmentSchema>;

/** Source pixel position of a normalized pin; the point is clamped inside the image. */
export function agentPinPixel(
  pin: { x: number; y: number },
  size: { width: number; height: number },
) {
  return {
    x: Math.min(size.width - 1, Math.max(0, Math.round(pin.x * size.width))),
    y: Math.min(size.height - 1, Math.max(0, Math.round(pin.y * size.height))),
  };
}
