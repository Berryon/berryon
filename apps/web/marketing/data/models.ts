import { DEFAULT_LOCALE, type MarketingLocale } from "../lib/i18n";
import { jaModelPageCopy } from "./locales/models.ja";
import { koModelPageCopy } from "./locales/models.ko";
import { zhModelPageCopy } from "./locales/models.zh-CN";
import { modelPageSchema } from "./schemas";

const rawModelPages = [
  {
    slug: "gpt-image-2",
    route: "/gpt-image-2",
    title: "Titanium field watch, rangefinder desk, and harbor poster",
    description:
      "Try one image here: a titanium field-watch packshot, rangefinder desk, exploded sneaker schematic, or harbor poster. Proof every word.",
    modelId: "gpt-image-2",
    bestFor: [
      "Commercial product stills",
      "Posters and social frames",
      "Exploded views and annotated boards",
      "Reference-led image editing",
    ],
    practicalNotes: [
      {
        title: "Write the prompt like a production brief",
        body: "Name the deliverable, subject, composition, required elements, and review criteria. For edits, specify the one change you want and what must remain unchanged.",
      },
      {
        title: "Treat generated text as draft material",
        body: "OpenAI documents improved text rendering, but also warns that precise placement and clarity can still fail. Proof every word and rebuild final typography.",
      },
      {
        title: "Separate the page tryout from the full route",
        body: "Berryon's core route can request up to four outputs and valid custom dimensions. This page deliberately exposes one medium-quality output and six common aspect ratios.",
      },
    ],
    limits: [
      {
        title: "Transparency is a preview feature",
        body: "OpenAI documents transparent PNG and WebP output in preview. This page does not expose the background control, so verify the returned file before relying on alpha.",
      },
      {
        title: "Precision and consistency still need review",
        body: "Precise composition and recurring brand elements can drift across runs. Use deterministic tools for exact production geometry.",
      },
    ],
    referenceLinks: [
      {
        source: "OpenAI API",
        title: "GPT Image 2 model reference",
        href: "https://developers.openai.com/api/docs/models/gpt-image-2",
        note: "Canonical API reference for the model route and image-generation capability.",
      },
      {
        source: "OpenAI",
        title: "Introducing ChatGPT Images 2.0",
        href: "https://openai.com/index/introducing-chatgpt-images-2-0/",
        note: "Launch context and examples for the image-generation system behind the model family.",
      },
      {
        source: "OpenAI Cookbook",
        title: "GPT Image generation models prompting guide",
        href: "https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide",
        note: "Official production guidance for briefs, structured visuals, edits, product work, and social creative.",
      },
    ],
    relatedTools: ["ai-background-remover", "ai-image-upscaler"],
    relatedPrompts: [
      "volt-lane-sneakers",
      "northframe-desk",
      "harbor-300-exploded",
      "fog-overpass-poster",
    ],
    faqs: [
      {
        question: "Can GPT Image 2 create final typography?",
        answer:
          "It can render useful text, but proof every word and rebuild critical typography before delivery.",
      },
      {
        question: "What is the practical workflow?",
        answer:
          "Start with a production brief, generate a small set, review composition and text, then move the selected result into the canvas.",
      },
    ],
    seo: {
      title: "GPT Image 2: Try Field Watch, Desk & Harbor | Berryon",
      description:
        "Try a titanium field-watch packshot, rangefinder desk, exploded sneaker schematic, or harbor poster with GPT Image 2. Generate one still on Berryon.",
      canonicalPath: "/gpt-image-2",
    },
  },
  {
    slug: "nano-banana-2",
    route: "/nano-banana-2",
    title: "Product stills, native banners, and strips",
    description:
      "One image per request, including native 4:1 banners and 1:4 strips. Judge four Berryon Nano Banana 2 jobs, then try your own direction.",
    modelId: "nano-banana-2",
    bestFor: [
      "Product and beverage stills",
      "Native 4:1 banners and 1:4 strips",
      "Fast single-image direction checks",
    ],
    practicalNotes: [
      {
        title: "Judge one still, then decide",
        body: "Each request returns one image. Use it for a direction check before a longer edit.",
      },
      {
        title: "Wide and tall ratios are available",
        body: "The route includes 1:4, 4:1, 1:8, and 8:1, plus common social crops.",
      },
    ],
    limits: [
      {
        title: "Not a batch generator",
        body: "Repeat the request when you need another image. This route does not return a set.",
      },
      {
        title: "Not a background remover",
        body: "Background removal is a separate tool. It is not a Nano Banana 2 control.",
      },
    ],
    referenceLinks: [
      {
        source: "Google",
        title: "Nano Banana 2 launch article",
        href: "https://blog.google/innovation-and-ai/technology/ai/nano-banana-2/",
        note: "Official Google article introducing Nano Banana 2 as Gemini 3.1 Flash Image.",
      },
      {
        source: "Google DeepMind",
        title: "Gemini 3.1 Flash Image model page",
        href: "https://deepmind.google/models/gemini-image/flash/",
        note: "Model page with examples, comparisons, and capability framing.",
      },
      {
        source: "Google DeepMind",
        title: "Gemini 3.1 Flash Image model card",
        href: "https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-3-1-Flash-Image-Model-Card.pdf",
        note: "Model-card reference for evaluation and safety context.",
      },
      {
        source: "Reddit",
        title: "Community discussion: Gemini 3.1 Flash Image spotted",
        href: "https://www.reddit.com/r/Bard/comments/1rea45x/nano_banana_2_is_real_gemini_31_flash_image_just/",
        note: "Community thread useful for tracking rollout reports and user comparisons.",
      },
    ],
    relatedTools: ["ai-background-remover", "ai-image-upscaler"],
    relatedPrompts: [],
    faqs: [
      {
        question: "When should I use Nano Banana 2?",
        answer:
          "Use it for a fast single-image direction check, especially banner, strip, and other unusual crops.",
      },
      {
        question: "Does it generate batches?",
        answer:
          "No. The registered route returns one image per request. Run it again for another still.",
      },
      {
        question: "Does Nano Banana 2 remove backgrounds?",
        answer: "No. Background removal is a separate tool.",
      },
    ],
    seo: {
      title: "Nano Banana 2 Generator: Products, Banners & Strips | Berryon",
      description:
        "Generate one image at a time with Nano Banana 2 (Gemini 3.1 Flash Image). See a product still, a yuzu launch, a native 4:1 banner, and a native 1:4 strip.",
      canonicalPath: "/nano-banana-2",
    },
  },
  {
    slug: "seedream-5-lite",
    route: "/seedream-5-lite",
    title: "Layouts, multilingual type, and sketch edits",
    description:
      "A studio-opening mind map, a four-language harbor poster, a workshop portrait, and a desk changed from red sketch marks. All four are Seedream 5.0 Lite runs.",
    modelId: "seedream-5-lite",
    bestFor: [
      "Dense layouts and mind maps",
      "Multilingual posters",
      "Photoreal portraits",
      "Sketch-guided edits",
    ],
    practicalNotes: [
      {
        title: "Put the words in the prompt",
        body: "Seedream 5.0 Lite does not look up live data on Berryon. Supply the labels, then proof the image.",
      },
      {
        title: "Name the script on each line",
        body: "A Korean line needs Hangul only. Chinese characters can leak into that line until the prompt says so.",
      },
    ],
    limits: [
      {
        title: "Up to four images, 2K or 3K",
        body: "Berryon returns up to four images per request at 2K or 3K. This page's tryout returns one.",
      },
      {
        title: "Layers are the Pro tool",
        body: "Lite does not return layers. Use the Seedream 5.0 Pro layer tool when you need them.",
      },
    ],
    referenceLinks: [
      {
        source: "ByteDance Seed",
        title: "Seedream 5.0 Lite",
        href: "https://seed.bytedance.com/en/seedream5_0_lite",
        note: "Official model page for layouts, multilingual type, photography, and marked edits.",
      },
      {
        source: "ByteDance Seed",
        title: "Introducing Seedream 5.0 Lite",
        href: "https://seed.bytedance.com/en/blog/deeper-thinking-more-accurate-generation-introducing-seedream-5-0-lite",
        note: "Launch note for the model.",
      },
    ],
    relatedTools: ["ai-background-remover", "ai-image-upscaler"],
    relatedPrompts: [],
    faqs: [
      {
        question: "What does Berryon expose for Seedream 5.0 Lite?",
        answer:
          "2K and 3K, up to four images per request, and the ratios 1:1, 3:2, 2:3, 3:4, 4:3, 9:16, 16:9, and 21:9. Sign in; each run uses credits. Live web search is not available.",
      },
      {
        question: "Are the pictures on this page Berryon runs?",
        answer:
          "Yes. They were generated on Berryon through the same Seedream 5.0 Lite APIMart route the product uses.",
      },
      {
        question: "Does Lite generation return layers?",
        answer: "No. Layer separation is the Seedream 5.0 Pro tool.",
      },
      {
        question: "Will it research labels for a chart or a multilingual line?",
        answer:
          "No. Put the words in the prompt, name each script, and proof the image. A Korean line should be Hangul only.",
      },
    ],
    seo: {
      title: "Seedream 5.0 Lite: Layouts, Multilingual Type & Sketch Edits | Berryon",
      description:
        "Seedream 5.0 Lite on the Berryon canvas: layouts, multilingual type, and sketch edits at 2K or 3K, up to four images. The stills are Berryon runs. Sign in and use credits.",
      canonicalPath: "/seedream-5-lite",
    },
  },
  {
    slug: "seedream-5-pro",
    route: "/seedream-5-pro",
    title: "Infographics, multilingual posters, and sketch edits",
    description:
      "A coffee infographic, a four-language festival poster, a dawn street portrait, and a living room changed from red sketch marks. All four are Seedream 5.0 Pro runs.",
    modelId: "seedream-5-pro",
    bestFor: [
      "Dense infographics",
      "Sketch-guided edits",
      "Photoreal portraits",
      "Multilingual posters",
    ],
    practicalNotes: [
      {
        title: "Put the facts in the prompt",
        body: "Seedream 5.0 Pro does not look up live data. Supply the labels and numbers, then proof the image.",
      },
      {
        title: "Name the script on each line",
        body: "A Korean line needs Hangul only. Chinese characters leaked into that line until the prompt said so.",
      },
    ],
    limits: [
      {
        title: "One image, 1K or 2K",
        body: "Berryon returns one image per request at 1K or 2K, with up to 10 reference images.",
      },
      {
        title: "Layers are a separate tool",
        body: "Image generation does not return layers. Use the Seedream 5.0 Pro layer tool when you need them.",
      },
    ],
    referenceLinks: [
      {
        source: "ByteDance Seed",
        title: "Seedream 5.0 Pro",
        href: "https://seed.bytedance.com/en/seedream5_0_pro",
        note: "Official model page for infographics, spatial edits, photographic detail, and multilingual text.",
      },
      {
        source: "ByteDance Seed",
        title: "Introducing Seedream 5.0 Pro",
        href: "https://seed.bytedance.com/en/blog/beyond-generation-it-understands-design-introducing-seedream-5-0-pro",
        note: "Launch note for the model.",
      },
    ],
    relatedTools: ["ai-background-remover", "ai-image-upscaler"],
    relatedPrompts: [],
    faqs: [
      {
        question: "What does Berryon expose for Seedream 5.0 Pro?",
        answer:
          "1K and 2K, one image per request, up to 10 reference images, and the ratios 1:1, 3:2, 2:3, 3:4, 4:3, 9:16, 16:9, and 21:9. Sign in; each run uses credits.",
      },
      {
        question: "Does generation return layers?",
        answer:
          "No. The living-room edit returns one image. Layer separation is a separate Berryon tool.",
      },
      {
        question: "How do I keep a multilingual poster clean?",
        answer:
          "Name each line and its script. The first festival poster mixed Chinese characters into the Korean line until the prompt said Hangul only. Check every language line.",
      },
      {
        question: "Will it research the facts in an infographic?",
        answer: "No. Put the labels and numbers in the prompt, then proof the result.",
      },
    ],
    seo: {
      title: "Seedream 5.0 Pro: Infographics, Multilingual Posters & Sketch Edits | Berryon",
      description:
        "Seedream 5.0 Pro image generator and editor on the Berryon canvas: infographics, multilingual posters, portraits, and sketch-guided edits. Sign in and use credits.",
      canonicalPath: "/seedream-5-pro",
    },
  },
  {
    slug: "seedance-2-0",
    route: "/seedance-2-0",
    title: "Volleyball rally and pottery studio as 15s Seedance 2.0 clips",
    description:
      "Try an indoor volleyball rally and a pottery studio take: two real 15-second Seedance 2.0 clips, 720p 16:9. Launch 2.0 or 2.0 Fast on this page.",
    modelId: "seedance-2.0",
    bestFor: [
      "Short camera-move tests",
      "Product and editorial video",
      "15-second 720p motion studies",
    ],
    practicalNotes: [
      {
        title: "Start from a strong still frame",
        body: "Image-to-video results are easier to judge when the source frame already has the subject, crop, lighting, and composition you want to preserve.",
      },
      {
        title: "Describe motion, not only style",
        body: "Useful prompts name the camera move, pacing, subject behavior, parallax, final hold, and what must not drift between frames.",
      },
      {
        title: "Use short clips as tests",
        body: "The registry exposes 4-15 second durations and common social/video aspect ratios. Treat the first clip as a motion test before planning a longer edit.",
      },
      {
        title: "Compare the same brief in 2.0 and 2.5",
        body: "Watch the same-prompt action and craft tests at /seedance-2-5-vs-2-0, or generate a Seedance 2.5 video at /seedance-2-5.",
      },
    ],
    limits: [
      {
        title: "Not a still-image generator",
        body: "Use an image model first when the reference frame is weak. Seedance is for motion after the visual direction exists.",
      },
      {
        title: "Identity and IP need stricter review",
        body: "Faces, characters, branded content, and copyrighted references can create quality and policy risk. Review every clip before reuse.",
      },
    ],
    referenceLinks: [
      {
        source: "ByteDance Seed",
        title: "Seedance 2.0 official page",
        href: "https://seed.bytedance.com/en/seedance2_0",
        note: "Official model page for Seedance 2.0.",
      },
      {
        source: "ByteDance Seed",
        title: "Seedance 2.0 official launch",
        href: "https://seed.bytedance.com/en/blog/official-launch-of-seedance-2-0?view_from=content_recommend",
        note: "Launch article describing the move toward unified multimodal audio-video generation.",
      },
      {
        source: "arXiv",
        title: "Seedance 2.0: Advancing Video Generation for World Complexity",
        href: "https://arxiv.org/abs/2604.14148",
        note: "Technical paper describing the model architecture and supported input modalities.",
      },
      {
        source: "Reddit",
        title: "Community discussion: actual Seedance 2.0 website",
        href: "https://www.reddit.com/r/generativeAI/comments/1rd8i4h/what_is_the_actual_website_for_seedance_20/",
        note: "Useful for understanding user confusion around official access and wrapper sites.",
      },
    ],
    relatedTools: ["ai-background-remover", "ai-image-upscaler"],
    relatedPrompts: [],
    faqs: [
      {
        question: "What do the Seedance 2.0 examples prove?",
        answer:
          "They are real 15-second, 720p, 16:9 outputs for judging camera movement, subject stability, pacing, and audio.",
      },
      {
        question: "Should I use Seedance 2.0 for still images?",
        answer:
          "No. Establish the visual direction with an image model first, then use Seedance to test motion.",
      },
    ],
    seo: {
      title: "Seedance 2.0: Try Volleyball & Pottery 15s | Berryon",
      description:
        "Try Seedance 2.0 on Berryon: an indoor volleyball rally and a pottery studio clip, each 15s at 720p, 16:9. Launch 2.0 or 2.0 Fast on this page.",
      canonicalPath: "/seedance-2-0",
    },
  },
];

export const modelPages = modelPageSchema.array().parse(rawModelPages);

const localizedModelPageCopy = {
  "zh-CN": zhModelPageCopy,
  ja: jaModelPageCopy,
  ko: koModelPageCopy,
} as const;

export function getLocalizedModelPages(locale: MarketingLocale = DEFAULT_LOCALE) {
  if (locale === "en") {
    return modelPages;
  }

  return modelPages.map((page) => {
    const copy = localizedModelPageCopy[locale][page.slug];
    return copy
      ? modelPageSchema.parse({
          ...page,
          ...copy,
          seo: { ...page.seo, ...copy.seo },
        })
      : page;
  });
}

export function getModelPageBySlug(slug: string, locale: MarketingLocale = DEFAULT_LOCALE) {
  return getLocalizedModelPages(locale).find((page) => page.slug === slug);
}
