/** Real GPT Image 2.6 outputs for the fashion/brand model-selection page. */
export const aiImageModelsForFashionAsset = (name: string) =>
  `/ai-image-models-for-fashion/${name}.webp`;

export const aiImageModelsForFashionAssets = {
  editorial: {
    src: aiImageModelsForFashionAsset("editorial"),
    width: 1200,
    height: 1500,
    alt: "Editorial fashion photograph of a model in an oversized orange wool coat",
  },
  campaignText: {
    src: aiImageModelsForFashionAsset("campaign-text"),
    width: 1200,
    height: 1500,
    alt: "Fashion campaign poster with the headline ATELIER 26 and an orange handbag",
  },
  garmentBefore: {
    src: aiImageModelsForFashionAsset("garment-before"),
    width: 1200,
    height: 1500,
    alt: "Studio photograph of a model in a plain beige utility jacket",
  },
  garmentAfter: {
    src: aiImageModelsForFashionAsset("garment-after"),
    width: 1200,
    height: 1500,
    alt: "The same model with the jacket changed to burnt-orange wool",
  },
  productMockup: {
    src: aiImageModelsForFashionAsset("product-mockup"),
    width: 1200,
    height: 1500,
    alt: "Serum bottle and orange silk scarf product mockup on travertine",
  },
  og: {
    src: aiImageModelsForFashionAsset("og"),
    width: 1200,
    height: 630,
    alt: "Best AI image models for fashion and brand content",
  },
} as const;

export const aiImageModelsForFashionOg = aiImageModelsForFashionAssets.og;
