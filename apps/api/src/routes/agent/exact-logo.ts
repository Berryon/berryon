import { type GenerationTaskMetadata, logoPlacementSchema, mediaKeyFromUrl } from "@repo/shared";
import { loadLogoCompositions } from "../../lib/composition-provenance";
import { assertMediaResourceAccess } from "../../lib/media-resource-access";
import { exactLogoInputSchema } from "./exact-logo-input";
import { resolveImageReference } from "./image-reference-sizing";
import type { EmitActionContext } from "./tool-execution";

export async function prepareExactLogo(
  input: Record<string, unknown>,
  references: string[],
  ctx: EmitActionContext,
  binding: EmitActionContext["imageEditBinding"],
): Promise<{
  references: string[];
  referenceSources: string[];
  exactLogo?: GenerationTaskMetadata["exactLogo"];
  baseUrl?: string;
  instruction?: string;
}> {
  const requested =
    input.exactLogo === undefined ? undefined : exactLogoInputSchema.parse(input.exactLogo);
  if (requested && input.removeRetainedLogo)
    throw new Error("Choose either logo placement or removal.");
  const placementOnly = Boolean(requested?.baseReferenceId);
  let artworkUrl = binding?.supportingOnly ? undefined : binding?.candidates[0]?.url;
  if (requested?.baseReferenceId) {
    const base = resolveImageReference(requested.baseReferenceId, ctx).url;
    if (binding?.supportingOnly || (artworkUrl && artworkUrl !== base))
      throw new Error("Choose the same artwork for the edit and logo placement.");
    artworkUrl = base;
  }
  if ((input.removeRetainedLogo || (requested && !requested.referenceId)) && !artworkUrl)
    throw new Error("Choose the existing artwork that contains the retained logo.");
  // A provider reference can be a palette or style sample. Only the edit base owns an inherited mark.
  const sources = artworkUrl
    ? [artworkUrl, ...references.filter((url) => url !== artworkUrl && !placementOnly)]
    : references;
  const keys = sources.map(mediaKeyFromUrl);
  const previous = await loadLogoCompositions(
    ctx.userId,
    keys.filter((key): key is string => Boolean(key)),
    ctx.projectId,
  );
  const byFinal = new Map(previous.map((item) => [item.key, item]));
  let exactLogo: GenerationTaskMetadata["exactLogo"] = artworkUrl
    ? byFinal.get(mediaKeyFromUrl(artworkUrl) ?? "")?.logo
    : undefined;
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
  }
  if (!exactLogo && !previous.length) return { references, referenceSources: references };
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
  if (!exactLogo) return providerSlots();
  if (input.removeRetainedLogo === true) return providerSlots();
  if (artworkUrl && mediaKeyFromUrl(artworkUrl) === mediaKeyFromUrl(exactLogo.logoUrl))
    throw new Error("Choose different resources for the artwork and original logo.");
  return {
    exactLogo,
    baseUrl: placementOnly ? slots[0].url : undefined,
    ...providerSlots(exactLogo.logoUrl),
    instruction: `Render only the unbranded artwork. Do not draw a logo, badge, placeholder or wordmark. Continue the surrounding background seamlessly through the reserved area: no panel, box, patch, label, border, shadow or color change. Leave clear space at ${exactLogo.anchor} for a mark ${Math.round(exactLogo.widthFraction * 100)}% of the artwork width, inset ${Math.round(exactLogo.marginFraction * 100)}% of the shorter edge.`,
  };
}
