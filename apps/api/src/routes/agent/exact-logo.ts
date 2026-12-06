import { type GenerationTaskMetadata, logoPlacementSchema, mediaKeyFromUrl } from "@repo/shared";
import { loadImageCompositions } from "../../lib/composition-provenance";
import { assertMediaResourceAccess } from "../../lib/media-resource-access";
import { exactLogoInputSchema } from "./exact-logo-input";
import { exactTextInputSchema, reserveTextSpace, resolveTextBlocks } from "./exact-text";
import { resolveImageReference } from "./image-reference-sizing";
import { currentLogoRequest, logoPlacementIntent } from "./logo-placement-intent";
import type { EmitActionContext } from "./tool-execution";

export function missingOriginalLogoPlacement(
  toolName: string,
  input: Record<string, unknown>,
  ctx: EmitActionContext,
) {
  if (toolName !== "generate_image" || input.exactLogo) return false;
  if (logoPlacementIntent(ctx).requested) return true;
  const message = currentLogoRequest(ctx);
  // A current attachment and an explicit request to place it distinguish original-artwork
  // requests from designing a new identity, discussing one or removing an existing mark.
  if (!ctx.referenceCatalog?.some((ref) => ref.source === "attached" && ref.currentTurn))
    return false;
  const placement =
    /(?:保留|放|贴|用|叠加|加上|保真|还原)[^。！？\n]{0,45}(?:原标|原版标志|原始标志|原始商标|上传的?(?:品牌)?(?:标志|商标|logo))|(?:原标|上传的?logo)[^。！？\n]{0,16}(?:左上|左下|右上|右下|原样保留)|\b(?:place|use|keep|preserve|paste|stamp|include|add|apply)\b[^.!?\n]{0,45}\b(?:original|supplied|attached|uploaded|exact)\b[^.!?\n]{0,28}\b(?:logo|mark|wordmark)\b/iu;
  const omit =
    /(?:不要|不必|不用|去掉|去除|移除)[^，。！？\n]{0,12}(?:原标|logo|标志)|\b(?:omit|remove|without|exclude|do not use|don't use)\b[^.!?\n]{0,25}\b(?:logo|mark|wordmark)\b/iu;
  return placement.test(message) && !omit.test(message);
}

// The server supplies the reserved region. A prompt describing the finished mark
// can make the provider paint a second tile beneath the deterministic overlay.
export function describesLogoInArtwork(input: Record<string, unknown>, ctx: EmitActionContext) {
  if (!input.exactLogo || typeof input.prompt !== "string") return false;
  if (logoPlacementIntent(ctx).mode === "placement") return false;
  return promptDescribesLogo(input.prompt);
}

function promptDescribesLogo(prompt: string) {
  return prompt.split(/[.!?;\n]/u).some((sentence) => {
    const mention = /\b(?:logos?|wordmarks?|logotypes?|plaques?)\b|原标|字标|标志牌/iu.exec(
      sentence,
    );
    if (!mention) return false;
    const before = sentence.slice(0, mention.index);
    return !/\b(?:no|without|omit|exclude|never|do not|don't|blank space for|clear space for|empty space for)\b[^,;]{0,45}$/iu.test(
      before,
    );
  });
}

export async function prepareImageComposition(
  input: Record<string, unknown>,
  references: string[],
  ctx: EmitActionContext,
  binding: EmitActionContext["imageEditBinding"],
): Promise<{
  references: string[];
  referenceSources: string[];
  exactText?: GenerationTaskMetadata["exactText"];
  exactLogo?: GenerationTaskMetadata["exactLogo"];
  baseUrl?: string;
  instruction?: string;
}> {
  const requested =
    input.exactLogo === undefined ? undefined : exactLogoInputSchema.parse(input.exactLogo);
  const textInput =
    input.exactText === undefined ? undefined : exactTextInputSchema.parse(input.exactText);
  const keepArtwork =
    textInput &&
    ("replace" in textInput ||
      (textInput.keepArtwork ?? typeof input.baseReferenceId === "string"));
  const intent = logoPlacementIntent(ctx);
  if (intent.requested && !requested)
    throw new Error("Use exactLogo with the requested anchor before submitting this edit.");
  if (requested && intent.mode === "unclear")
    throw new Error(
      "Clarify whether the artwork should change along with the logo before submitting.",
    );
  const message = currentLogoRequest(ctx);
  if (
    requested &&
    ctx.currentEditRequest !== undefined &&
    !intent.requested &&
    logoPlacementIntent({ ...ctx, currentEditRequest: undefined, imagePins: undefined }).requested
  )
    throw new Error("Use the current instruction to choose whether and where to place the logo.");
  if (requested?.baseReferenceId && message && !intent.requested && intent.mode === "unspecified")
    throw new Error("Confirm whether to change the artwork or only place the logo.");
  const placementOnly =
    keepArtwork ||
    intent.mode === "placement" ||
    (Boolean(requested?.baseReferenceId) &&
      (!message || (intent.requested && intent.mode === "unspecified")));
  let artworkUrl = binding?.supportingOnly ? undefined : binding?.candidates[0]?.url;
  if (keepArtwork) {
    const ref = resolveImageReference(input.baseReferenceId, ctx);
    if (artworkUrl && artworkUrl !== ref.url)
      throw new Error("Choose the current edit target as baseReferenceId.");
    artworkUrl = ref.url;
  }
  if (requested?.baseReferenceId || placementOnly || (requested && !requested.referenceId)) {
    if (binding?.supportingOnly)
      throw new Error("Choose an edit base before composing onto existing artwork.");
    if (!artworkUrl && requested?.baseReferenceId)
      artworkUrl = resolveImageReference(requested.baseReferenceId, ctx).url;
    const selected = ctx.canvasContext?.selectedShapeIds;
    if (!artworkUrl && selected?.length === 1)
      artworkUrl = resolveImageReference(selected[0], ctx).url;
    if (!artworkUrl)
      throw new Error("Choose the existing artwork that contains the retained logo.");
  }
  // A provider reference can be a palette or style sample. Only the edit base owns an inherited mark.
  const sources = artworkUrl
    ? [artworkUrl, ...references.filter((url) => url !== artworkUrl && !placementOnly)]
    : references;
  const keys = sources.map(mediaKeyFromUrl);
  const previous = await loadImageCompositions(
    ctx.userId,
    keys.filter((key): key is string => Boolean(key)),
    ctx.projectId,
  );
  const byFinal = new Map(previous.map((item) => [item.key, item]));
  const prior = artworkUrl ? byFinal.get(mediaKeyFromUrl(artworkUrl) ?? "") : undefined;
  let exactLogo = prior?.logo;
  const exactText = resolveTextBlocks(textInput, prior?.text);
  const textInstruction = exactText ? reserveTextSpace(exactText) : undefined;
  const inherited = exactLogo;
  if (requested) {
    const brandLogo = ctx.brandContext?.references.find(
      (ref) =>
        ref.type === "logo" &&
        ref.useAsGenerationReference &&
        `brand-logo:${ref.id}` === requested.referenceId,
    );
    let logoUrl = inherited?.logoUrl;
    if (requested.referenceId)
      logoUrl = brandLogo?.url ?? resolveImageReference(requested.referenceId, ctx).url;
    if (!logoUrl)
      throw new Error("This artwork has no retained logo. Supply the original logo referenceId.");
    const placement = logoPlacementSchema.safeParse({
      anchor: requested.anchor,
      widthFraction: requested.widthFraction ?? inherited?.widthFraction,
      marginFraction: requested.marginFraction ?? inherited?.marginFraction,
    });
    if (!placement.success)
      throw new Error(
        "Set widthFraction and marginFraction when placing a logo for the first time.",
      );
    exactLogo = { ...placement.data, logoUrl };
    if (
      inherited &&
      /同样大小和边距|大小和边距不变|same size and (?:inset|margin)/iu.test(currentLogoRequest(ctx))
    ) {
      exactLogo.widthFraction = inherited.widthFraction;
      exactLogo.marginFraction = inherited.marginFraction;
    }
  }
  if (!exactLogo && !exactText && !previous.length)
    return { references, referenceSources: references };
  // Revalidate the public-facing resources before substituting any private intermediate.
  await assertMediaResourceAccess(ctx.userId, [
    ...new Set([...(exactLogo ? [exactLogo.logoUrl] : []), ...sources]),
  ]);
  const slots = sources.map((source, i) => ({
    source,
    url: byFinal.get(keys[i] ?? "")?.baseUrl ?? source,
  }));
  function providerSlots(omittedLogo?: string) {
    const unique = new Map<string, string>();
    for (const slot of slots) {
      if (omittedLogo && mediaKeyFromUrl(slot.url) === mediaKeyFromUrl(omittedLogo)) continue;
      if (!unique.has(slot.url)) unique.set(slot.url, slot.source);
    }
    return { references: [...unique.keys()], referenceSources: [...unique.values()] };
  }
  const textPlacement = {
    exactText,
    instruction: textInstruction,
    baseUrl: placementOnly ? slots[0]?.url : undefined,
  };
  if (!exactLogo) return { ...providerSlots(), ...textPlacement };
  if (
    !requested &&
    /(?:去掉|移除|去除|删除)(?:这个|原有的?|原始的?)?(?:原标|标志|商标|logo)|\b(?:remove|omit|exclude) (?:the |its )?(?:original )?(?:logo|wordmark)\b/iu.test(
      currentLogoRequest(ctx),
    )
  )
    return { ...providerSlots(), ...textPlacement };
  if (!placementOnly && typeof input.prompt === "string" && promptDescribesLogo(input.prompt)) {
    throw new Error(
      "Describe only the unbranded artwork in prompt. The original logo is already retained and will be pasted onto the finished image.",
    );
  }
  if (artworkUrl && mediaKeyFromUrl(artworkUrl) === mediaKeyFromUrl(exactLogo.logoUrl))
    throw new Error("Choose different resources for the artwork and original logo.");
  return {
    exactLogo,
    exactText,
    baseUrl: placementOnly ? slots[0].url : undefined,
    ...providerSlots(exactLogo.logoUrl),
    instruction:
      `Render only the unbranded artwork. Do not draw a logo, badge, placeholder or wordmark. Continue the surrounding background seamlessly through the reserved area: no panel, box, patch, label, border, shadow or color change. Leave clear space at ${exactLogo.anchor} for a mark ${Math.round(exactLogo.widthFraction * 100)}% of the artwork width, inset ${Math.round(exactLogo.marginFraction * 100)}% of the shorter edge.` +
      (textInstruction ? `\n${textInstruction}` : ""),
  };
}
