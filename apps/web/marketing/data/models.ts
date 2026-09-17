import { DEFAULT_LOCALE, type MarketingLocale } from "../lib/i18n";
import { jaModelPageCopy } from "./locales/models.ja";
import { koModelPageCopy } from "./locales/models.ko";
import { zhModelPageCopy } from "./locales/models.zh-CN";
import { modelPageSchema } from "./schemas";

const rawModelPages = [
  {
    slug: "gpt-image-2",
    route: "/gpt-image-2",
    title: "Posters, product shots, and edits you can review",
    description:
      "OpenAI GPT Image 2 generates and edits images from text and image input. Use it for commercial stills, posters, and exploded views — then proof every word.",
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
      title: "GPT Image 2 Generator: Posters, Product Shots & Edits | Berryon",
      description:
        "Generate and edit images with OpenAI GPT Image 2. See real product shots, posters, and exploded views — then try one medium-quality image here. Proof every word.",
      canonicalPath: "/gpt-image-2",
    },
  },
  {
    slug: "nano-banana-2",
    route: "/nano-banana-2",
    title: "Nano Banana 2 for Fast Image Iteration",
    description:
      "Nano Banana 2 is useful for fast single-image exploration, broad aspect-ratio tests, and visual directions that need quick judgment before deeper editing.",
    modelId: "nano-banana-2",
    bestFor: [
      "Fast single-image prompt tests",
      "Fashion, product, and social visual variations",
      "Wide and tall aspect-ratio experiments",
    ],
    practicalNotes: [
      {
        title: "Use it when speed matters more than batch volume",
        body: "The registered route is single-output, so it is better for rapid direction checks than for large variant sets.",
      },
      {
        title: "Aspect-ratio coverage is the main advantage",
        body: "It supports unusually wide and tall ratios, including 1:4, 4:1, 1:8, and 8:1. That makes it practical for banners, strips, and nonstandard social layouts.",
      },
      {
        title: "Keep the prompt focused",
        body: "One subject, one composition goal, one crop, and a few stable constraints usually beat prompts that ask for multiple unrelated panels.",
      },
    ],
    limits: [
      {
        title: "Not a batch generator",
        body: "The model registry exposes one output per request. Pages should not promise multi-image generation unless the app wraps repeated runs explicitly.",
      },
      {
        title: "Not a background-removal model",
        body: "Background removal is a separate fixed operation. It should be presented as post-processing, not as a Nano Banana 2 capability.",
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
    relatedPrompts: [
      "archive-fisheye-matcha-girl",
      "social-ad-variant-board",
      "paid-social-hook-frame",
      "navy-field-watch-packshot",
    ],
    faqs: [
      {
        question: "When should I use Nano Banana 2?",
        answer:
          "Use it for fast single-image direction checks, especially when testing unusual wide or tall aspect ratios.",
      },
      {
        question: "Does it generate batches?",
        answer:
          "The registered route returns one output per request, so repeat runs when you need a set of variations.",
      },
    ],
    seo: {
      title: "Nano Banana 2 Image Generator | Berryon",
      description:
        "See Nano Banana 2 strengths, limits, aspect-ratio support, references, and prompt examples for fast product, fashion, and social visuals.",
      canonicalPath: "/nano-banana-2",
    },
  },
  {
    slug: "seedance-2-0",
    route: "/seedance-2-0",
    title: "Seedance 2.0 for camera-move video tests",
    description:
      "Two real 15-second Seedance 2.0 clips—an indoor volleyball rally and a pottery studio take. Judge camera move, subject stability, and pacing before you launch 2.0 or 2.0 Fast.",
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
      title: "Seedance 2.0: 15s camera-move & product motion tests | Berryon",
      description:
        "Watch real Seedance 2.0 videos: volleyball rally and pottery studio, 15s 720p. Then launch 2.0 on canvas or compare the same prompts with 2.5.",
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
