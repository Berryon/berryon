import type { MarketingToolPage } from "./schemas";

export const commercialToolPages: MarketingToolPage[] = [
  {
    slug: "ai-product-photography",
    route: "/ai-product-photography",
    title: "AI Product Photography from One Product Photo",
    description:
      "Upload one casual smartphone photo of your product and generate clean studio white-background or sunlit lifestyle shots while keeping packaging text, silhouette, and proportions intact. Continue in the Berryon canvas to build full e-commerce listing boards.",
    heroMode: "reference-redraw",
    primaryKeyword: "ai product photography",
    requiresReferenceImage: true,
    relatedTools: ["ai-background-remover", "ai-image-upscaler", "ai-watermark-remover"],
    promptPresetIds: [],
    faqs: [
      {
        question: "Will AI product photography keep my packaging text and logo accurate?",
        answer:
          "The default studio instruction locks your product's exact geometry, colors, and printed label typography while rebuilding only the surface, lighting, and backdrop. Always inspect small ingredient lines and SKU numbers before publishing to a storefront.",
      },
      {
        question:
          "Can I generate both white-background listing images and lifestyle scenes from one photo?",
        answer:
          "Yes. Start with the clean studio instruction for marketplace-ready shots, or edit the prompt to place the same product on travertine stone, linen, or sunlit countertop sets. Open the result in the Berryon canvas to compare variants side by side and add editable headline text.",
      },
      {
        question: "What kind of source photo works best?",
        answer:
          "A sharp, well-lit phone photo where the entire product and front label are clearly visible and unobstructed. Avoid holding the bottle in front of the label or cropping off the cap or base.",
      },
      {
        question: "Do I need an account or credits?",
        answer:
          "Previewing your uploaded photo is local and free. Generating studio product images requires sign-in and Berryon credits; new accounts receive signup credits, and the exact estimate appears before you submit.",
      },
      {
        question: "Can I use these product photos for Shopify, Amazon, or paid ads?",
        answer:
          "Yes, when you upload product photos you own or have permission to edit. Verify dimensions, background compliance, and label legibility against each marketplace's listing policy before going live.",
      },
      {
        question: "How is this different from a background remover?",
        answer:
          "A background remover cuts out your existing lighting and flat reflections as-is. AI Product Photography re-lights the scene, adds natural grounded contact shadows, and places the product inside a coherent studio or editorial set.",
      },
    ],
    seo: {
      title: "AI Product Photography: Studio & Lifestyle Shots from One Photo | Berryon",
      description:
        "Turn one smartphone product photo into clean white-background or editorial lifestyle shots while keeping packaging labels and geometry intact. Editable prompt, real proofs, canvas ready.",
      canonicalPath: "/ai-product-photography",
    },
  },
  {
    slug: "photo-restoration",
    route: "/photo-restoration",
    title: "AI Photo Restoration for Old & Damaged Photos",
    description:
      "Upload a scanned or photographed old family print to remove creases, scratches, dust, yellowing, and blur while keeping the original people, expressions, clothing, and period character intact.",
    heroMode: "reference-redraw",
    primaryKeyword: "photo restoration",
    requiresReferenceImage: true,
    relatedTools: ["ai-image-upscaler", "ai-background-remover", "ai-age-filter"],
    promptPresetIds: [],
    faqs: [
      {
        question: "What kinds of damage can AI photo restoration repair?",
        answer:
          "It repairs paper fold creases, white surface scratches, film dust specks, faded sepia or magenta color shifts, and mild focus softness while preserving the original composition and subject.",
      },
      {
        question: "Will restoration change my family member's face?",
        answer:
          "The default restoration prompt explicitly forbids beautification or inventing new features. On heavily torn or missing facial areas, the model still has to estimate missing pixels—always compare the restored face closely with your original print.",
      },
      {
        question: "Can I animate my restored photo into a short video afterward?",
        answer:
          "Yes. Restoring scratches and blur first gives much cleaner motion results. Download your restored image and open Berryon's Animate Old Photos page (/animate-old-photos) to create a gentle four-second vertical clip.",
      },
      {
        question: "Should I scan the print or take a phone photo?",
        answer:
          "A flatbed scan at 300–600 DPI gives the cleanest detail. If you use a phone camera, shoot straight down near soft window light without flash so glossy glare does not hide faces.",
      },
      {
        question: "Do I need an account or credits?",
        answer:
          "Local upload preview is free. Running AI restoration requires sign-in and Berryon credits, with the credit estimate shown clearly before generation.",
      },
      {
        question: "Can it restore severely torn photos with large missing sections?",
        answer:
          "Small cracks, creases, and edge tears clean up reliably. When a large portion of a face or clothing is physically missing, treat the restored region as an approximation and review carefully before printing.",
      },
    ],
    seo: {
      title: "AI Photo Restoration: Fix Old, Creased & Faded Photos Online | Berryon",
      description:
        "Restore creased, scratched, faded, and blurry old family photographs while preserving real facial features and natural film grain. Then animate your restored print in one click.",
      canonicalPath: "/photo-restoration",
    },
  },
];
