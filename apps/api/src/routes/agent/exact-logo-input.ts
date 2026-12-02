import { logoPlacementSchema } from "@repo/shared";
import { z } from "zod";

export const exactLogoInputSchema = logoPlacementSchema
  .partial({ widthFraction: true, marginFraction: true })
  .extend({
    referenceId: z
      .string()
      .min(1)
      .optional()
      .describe(
        "Catalog ID of the original logo. Omit to reuse the original already pasted on the selected artwork.",
      ),
    baseReferenceId: z
      .string()
      .min(1)
      .optional()
      .describe(
        "For placement alone, use the existing artwork ID and new anchor to stamp it without a generation charge. For artwork changes, put the artwork in referenceIds and set only the new anchor to reuse its retained mark. Omitted size and margin preserve the existing placement.",
      ),
  });
