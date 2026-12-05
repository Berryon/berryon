import { type PdpPackDefinition, type PdpPackSlot, serializePdpStyleLock } from "@repo/shared";

/**
 * Product identity is repeated in every prompt. Image models drift most on glaze colour,
 * handle geometry and the spiral interior, so the clause names each of those explicitly.
 */
const PRODUCT_IDENTITY_CLAUSE = [
  "The uploaded photo is the only source of product identity.",
  "Keep the exact same dripper: the same conical silhouette and wall thickness, the same matte sand glaze and its speckle, the same spiral rib pattern inside the cone, the same single curved handle, the same rim spout and the same unglazed foot ring.",
  "Do not redesign, restyle, recolour, resize or substitute parts. Do not add a second product, a saucer, a lid, packaging or accessories unless the shot explicitly asks for them.",
  "The result must read as the same physical object photographed again.",
].join(" ");

/**
 * Copy is overlaid on the canvas, never rendered by the model. This clause is deliberately
 * blunt: image models add plausible-looking labels and gibberish poster text when given room.
 */
const NO_MODEL_TEXT_CLAUSE = [
  "Do not render any text, letters, numbers, captions, labels, badges, watermarks, logos or signatures anywhere in the image.",
  "Any surface that would normally carry printing stays blank.",
  "Leave the reserved empty area genuinely empty — no props, no pattern, no vignette.",
].join(" ");

export type PdpSlotPromptInput = {
  pack: PdpPackDefinition;
  slot: PdpPackSlot;
};

/**
 * Compose one slot prompt: style lock, then product identity, then the slot directive, then
 * the shared no-text rule. Order is fixed so the same pack always produces identical prompts.
 */
export function buildPdpSlotPrompt({ pack, slot }: PdpSlotPromptInput): string {
  const parts = [
    `Create one image for a ${pack.product.category.toLowerCase()} product set: ${pack.product.name}.`,
    serializePdpStyleLock(pack.styleLock),
    slot.reference === "source" ? PRODUCT_IDENTITY_CLAUSE : "",
    slot.promptFragment,
    NO_MODEL_TEXT_CLAUSE,
    slot.negative ? `Avoid: ${slot.negative}.` : "",
  ];
  return parts.filter((part) => part.trim().length > 0).join("\n\n");
}

/**
 * Prompt for the canonical source photo. It is generated once per pack and becomes the
 * reference for every slot, which mirrors a merchant uploading their best studio shot.
 */
export function buildPdpSourcePrompt(pack: PdpPackDefinition): string {
  return [
    `Studio catalogue photo of ${pack.product.name}: a conical ceramic pour-over coffee dripper with a matte sand glaze, a spiral rib pattern inside the cone, one curved handle, a small rim spout and an unglazed foot ring.`,
    "Shot straight on at a slight three-quarter angle, the whole product in frame, on a pure white seamless background with a soft contact shadow.",
    "Photorealistic product photography, even soft light, sharp focus on the rim and ribs, true-to-life glaze colour.",
    "No paper filter, no coffee, no props, no hands, no packaging, no text, no logo, no watermark.",
  ].join(" ");
}
