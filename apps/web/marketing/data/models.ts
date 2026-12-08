import { MARKETING_BILLING } from "../lib/format-usd";
import { DEFAULT_LOCALE, type MarketingLocale } from "../lib/i18n";
import { MARKETING_PRICES } from "../lib/marketing-price";
import { jaModelPageCopy } from "./locales/models.ja";
import { koModelPageCopy } from "./locales/models.ko";
import { zhModelPageCopy } from "./locales/models.zh-CN";
import { modelPageSchema } from "./schemas";

const gptImage2LowPrice = MARKETING_PRICES.gptImage2Low;
const gptImage2MediumPrice = MARKETING_PRICES.gptImage2Medium;
const gptImage2HighPrice = MARKETING_PRICES.gptImage2High;
const seedream5LitePrice = MARKETING_PRICES.seedream5Lite;
const seedream5Pro1KPrice = MARKETING_PRICES.seedream5Pro1K;
const seedream5Pro2KPrice = MARKETING_PRICES.seedream5Pro2K;
const seedream55Price1K = MARKETING_PRICES.seedream55Price1K;
const seedream55Price2K = MARKETING_PRICES.seedream55Price2K;
const klingImagePrice = MARKETING_PRICES.klingImage;

const rawModelPages = [
  {
    slug: "gpt-image-2",
    route: "/gpt-image-2",
    title: "Generate campaign stills",
    description:
      "Photoreal lookbook frames from a production brief. Generate one still on Berryon, then proof it.",
    modelId: "gpt-image-2",
    bestFor: [
      "Photoreal campaign and lookbook stills",
      "Production-brief prompts",
      "Reference-led image editing on the canvas",
      "Draft text you still proof",
    ],
    practicalNotes: [
      {
        title: "Write the prompt like a production brief",
        body: "Name the deliverable, subject, light, crop, and what must stay out of frame. The prompt cards on this page are the briefs that produced the stills.",
      },
      {
        title: "Treat generated text as draft material",
        body: "OpenAI documents improved text rendering, but precise placement and clarity can still fail. Proof every word and rebuild final typography.",
      },
      {
        title: "Separate this page from the canvas",
        body: "This page generates one image at a time across six common aspect ratios. The default quality is medium. Image edits, up to four outputs, and valid custom dimensions are on the canvas.",
      },
    ],
    limits: [
      {
        title: "Proof every word",
        body: "Rendered type can misspell or drift. Rebuild legal copy, prices, and final typography.",
      },
      {
        title: "The next run can differ",
        body: "Characters, garments, and small marks can change between generations. Compare every result.",
      },
      {
        title: "Quality sets the price",
        body: `A low-quality still on this page costs ${gptImage2LowPrice}, a medium still costs ${gptImage2MediumPrice}, and high quality costs ${gptImage2HighPrice}, depending on the aspect ratio. Each price is the supplier list price and shows before you run.`,
      },
      {
        title: "Exact geometry belongs in another tool",
        body: "Masks, diagrams, and production measurements are guidance here. Use a deterministic tool when the pixels must match a spec.",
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
    relatedPrompts: [],
    faqs: [
      {
        question: "How much does a GPT Image 2 still cost?",
        answer: `Low quality costs ${gptImage2LowPrice}, medium costs ${gptImage2MediumPrice}, and high quality costs ${gptImage2HighPrice}, depending on the aspect ratio. New accounts start with ${MARKETING_BILLING.signupBalance} of balance.`,
      },
      {
        question: "What should a GPT Image 2 prompt include?",
        answer:
          "Name the deliverable, the subject, the light, the crop, and what must stay out of frame. The cards on this page are the prompts that produced the stills. Copy one and change the subject. Proof any text the image renders.",
      },
      {
        question: "Does Berryon sell a GPT Image 2 API?",
        answer:
          "No. OpenAI documents a GPT Image 2 API. Berryon does not sell API access. Generate on this page or in the canvas.",
      },
      {
        question: "Can GPT Image 2 set final typography?",
        answer:
          "It can render useful text, but proof every word and rebuild critical typography before delivery.",
      },
    ],
    seo: {
      title: "GPT Image 2: Generate Campaign Stills | Berryon",
      description: `Generate photoreal campaign and lookbook stills with GPT Image 2 on Berryon. A medium still costs ${gptImage2MediumPrice}.`,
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
        answer: `2K and 3K, up to four images per request, and the ratios 1:1, 3:2, 2:3, 3:4, 4:3, 9:16, 16:9, and 21:9. Sign in; each image costs ${seedream5LitePrice}. Live web search is not available.`,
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
      description: `Seedream 5.0 Lite on the Berryon canvas: layouts, multilingual type, and sketch edits at 2K or 3K, up to four images. Real Berryon runs. ${seedream5LitePrice} per image.`,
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
        answer: `1K and 2K, one image per request, up to 10 reference images, and the ratios 1:1, 3:2, 2:3, 3:4, 4:3, 9:16, 16:9, and 21:9. Sign in; an image costs ${seedream5Pro1KPrice} at 1K or ${seedream5Pro2KPrice} at 2K.`,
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
      description: `Seedream 5.0 Pro on the Berryon canvas: infographics, multilingual posters, portraits, and sketch-guided edits at 1K or 2K. ${seedream5Pro1KPrice} per image at 1K, ${seedream5Pro2KPrice} at 2K.`,
      canonicalPath: "/seedream-5-pro",
    },
  },
  {
    slug: "seedream-5-5",
    route: "/seedream-5-5",
    title: "Edits that stay stable across long rounds",
    description:
      "Released 9 November 2026, Seedream 5.5 is built for multi-round work: unedited areas stay put, dense small text is set more accurately, and skin and light look more photographic. Berryon runs it at 1K or 2K with up to 10 references, one image per request. It is not the Pro tier.",
    modelId: "seedream-5.5",
    bestFor: [
      "Multi-round edits on one working image",
      "Dense small text in posters and infographics",
      "Photoreal product and portrait detail",
      "Reference-led retouching",
    ],
    practicalNotes: [
      {
        title: "Keep one image as the working file",
        body: "Each pass feeds the previous result back in. Save a checkpoint every few rounds. Untouched areas hold up longer than in earlier Seedream versions, but they still drift over many passes.",
      },
      {
        title: "Write the facts, then proof them",
        body: "Seedream 5.5 does not look anything up. Put every label, price, and number in the prompt and proof each one at 100% zoom.",
      },
      {
        title: "Name the script on each line",
        body: "Dense Chinese and English copy is this model's strongest text case. Proof it anyway, and check other scripts line by line.",
      },
      {
        title: "Flat stills only",
        body: "This route returns one flat image. Native RGBA and layer splitting exist upstream, but Berryon has not opened them here, so plan a separate cutout or the Seedream 5.0 Pro layer tool.",
      },
    ],
    proofs: [
      {
        id: "hero-desk",
        src: "/seedream-5-5/hero-desk.webp",
        width: 1600,
        height: 900,
        aspectRatio: "16:9",
        title: "A designer's desk in late-afternoon light",
        caption:
          "Wood grain, dust in the air, and a brass lamp keeping its highlights. Shot as a single 2K still, no reference images.",
        prompt:
          "A quiet designer's desk photographed from a low three-quarter angle at late afternoon: a matte black mechanical keyboard, a warm brass desk lamp, a stack of three hardcover books, a ceramic cup of black coffee, and a single monstera leaf in a stoneware vase. Soft window light rakes across the wood grain, dust motes visible, deep but clean shadows, natural colors, editorial product photography, no text, no logos.",
      },
      {
        id: "edit-source",
        src: "/seedream-5-5/edit-source.webp",
        width: 1200,
        height: 900,
        aspectRatio: "4:3",
        title: "The source still",
        caption:
          "Seven books in a fixed order, a stoneware vase, a brass clock, and one framed print. Each later pass has to leave these alone.",
        prompt:
          "A calm reading corner photographed straight on: a pale oak shelf with seven books of different heights, a stoneware vase with two dried branches, a linen armchair in oatmeal, a small round side table with a brass clock, a wool rug, and a white wall with a thin framed print. Soft daylight from the left, realistic interior photography, sharp small details, no text, no logos.",
      },
      {
        id: "edit-round-1",
        src: "/seedream-5-5/edit-round-1.webp",
        width: 1200,
        height: 900,
        aspectRatio: "4:3",
        title: "Edit 1 · add one stool",
        caption:
          "A woven-seat walnut stool joins the rug. The books stay in order and the branches keep their shape.",
        prompt:
          "Keep this photograph's camera angle, light, shelf, books, vase, branches, armchair, rug, wall, framed print and clock exactly as they are. Add one small walnut stool with a woven seat in front of the armchair, sitting on the rug. Do not move or restyle anything else. No text, no logos.",
      },
      {
        id: "edit-round-2",
        src: "/seedream-5-5/edit-round-2.webp",
        width: 1200,
        height: 900,
        aspectRatio: "4:3",
        title: "Edit 2 · change the upholstery",
        caption:
          "The armchair turns olive velvet with its folds intact; the new stool and every book stay where they were.",
        prompt:
          "Keep everything in this photograph unchanged, including the walnut stool, the books and their order, the vase, the branches, the framed print, the clock and the shadows. Change only the armchair upholstery from oatmeal linen to muted olive velvet, keeping its shape and folds. No text, no logos.",
      },
      {
        id: "edit-round-3",
        src: "/seedream-5-5/edit-round-3.webp",
        width: 1200,
        height: 900,
        aspectRatio: "4:3",
        title: "Edit 3 · swap only the wall print",
        caption:
          "Three passes later, the print is charcoal on the same nail. Camera angle, chair, stool and shadows survived.",
        prompt:
          "Keep everything in this photograph unchanged, including the olive velvet armchair, the walnut stool, the shelf, the books, the vase, the branches, the clock and the rug. Replace only the thin framed print on the wall with a small abstract charcoal drawing in a matching frame, same size and position. No text, no logos.",
      },
      {
        id: "text-poster",
        src: "/seedream-5-5/text-poster.webp",
        width: 1080,
        height: 1440,
        aspectRatio: "3:4",
        title: "Small type, still legible",
        caption:
          "Three paragraphs of 8pt body copy, a Chinese title block, four dates and a footer line. Every line came back spelled as prompted.",
        prompt:
          'A dense risograph exhibition poster titled "SMALL TYPE, STILL LEGIBLE" in bold condensed capitals. Below it, three stacked paragraphs of genuinely small English body copy about letterpress printing, set in two columns, 8pt equivalent, with a drop cap. A side column lists four dates: "03.14", "04.02", "04.19", "05.08". A footer line reads "HALL C · 11:00—19:00 · FREE ENTRY". A second poster block repeats the title in Simplified Chinese "小字依然清晰" plus one small Chinese caption line. Cream paper, deep teal and burnt orange inks, visible halftone dots, every line spelled exactly as given, no extra words, no logos.',
      },
      {
        id: "portrait-baker",
        src: "/seedream-5-5/portrait-baker.webp",
        width: 1200,
        height: 1600,
        aspectRatio: "3:4",
        title: "Photoreal skin, two light sources",
        caption:
          "Warm oven light on one side, cool kitchen on the other. Pores, flour on the knuckles, and a small burn scar all survive at 2K.",
        prompt:
          "A close environmental portrait of a baker in her fifties pulling a tray from a deck oven before dawn, warm oven light on her face, cool blue kitchen behind. Natural skin texture with pores, fine lines, a small burn scar on her forearm, flour dust on her apron and knuckles. Shot on 85mm at f/2, shallow depth of field, photojournalistic, no text, no logos.",
      },
    ],
    limits: [
      {
        title: "One image, 1K or 2K",
        body: "Berryon returns one image per request at 1K or 2K, with up to 10 reference images. APIMart lists no 4K tier for this model.",
      },
      {
        title: "No transparent output yet",
        body: "Seedream 5.5 can emit RGBA natively, but this Berryon route returns a normal image. Use the background remover when you need a cutout.",
      },
      {
        title: "Layers are a separate tool",
        body: "Generation returns one flat image. Use the Seedream 5.0 Pro layer tool when you need separated layers.",
      },
      {
        title: "No live research",
        body: "The model does not browse. Supply the data behind a chart or a price table yourself.",
      },
    ],
    referenceLinks: [
      {
        source: "ByteDance Seed",
        title: "Seedream 5.5",
        href: "https://seed.bytedance.com/en/seedream5_5",
        note: "Official model page for multi-round editing, RGBA assets, and text rendering.",
      },
      {
        source: "ByteDance Seed",
        title: "Introducing Seedream 5.5",
        href: "https://seed.bytedance.com/en/blog/more-realistic-images-more-stable-editing-across-100-rounds-introducing-seedream-5-5",
        note: "Launch note, published 2026-11-09.",
      },
    ],
    relatedTools: ["ai-background-remover", "ai-image-upscaler"],
    relatedPrompts: [],
    faqs: [
      {
        question: "What does Berryon expose for Seedream 5.5?",
        answer: `1K and 2K, one image per request, up to 10 reference images, and the ratios 1:1, 3:2, 2:3, 3:4, 4:3, 9:16, 16:9, and 21:9. Sign in; an image costs ${seedream55Price1K} at 1K or ${seedream55Price2K} at 2K.`,
      },
      {
        question: "Do I get 100 rounds of editing?",
        answer:
          "That figure is ByteDance's own evaluation of repeated edits on one image. Berryon sends each pass as its own run, so you re-attach the last result yourself. Proof each round before you rely on it.",
      },
      {
        question: "Do I get a transparent image?",
        answer:
          "No. The model can output RGBA, but this Berryon route returns a normal image. Remove the background in a separate step if you need a cutout.",
      },
      {
        question: "Is Seedream 5.5 a Pro model?",
        answer:
          "No. ByteDance shipped 5.5 first and said a Pro version of the series will follow. Seedream 5.0 Pro remains the layer tool's model.",
      },
    ],
    seo: {
      title: "Seedream 5.5: Multi-Round Edits & Sharper Text | Berryon",
      description:
        "Seedream 5.5 on Berryon: repeated edits that keep untouched areas, denser small text, and photoreal detail at 1K or 2K.",
      canonicalPath: "/seedream-5-5",
    },
  },
  {
    slug: "kling-image-4-0",
    route: "/kling-image-4-0",
    title: "Product detail kept intact",
    description:
      "Kling Image 4.0 is Kling's still-image model. The video line is separate. Berryon runs it at 2K or 4K with up to 10 reference images, one to four images per request, and the usual ratios including 21:9.",
    modelId: "kling-v4-image",
    bestFor: [
      "Product and packaging detail",
      "Dense small text on posters",
      "Reference-led compositions",
      "Wide 21:9 frames",
    ],
    practicalNotes: [
      {
        title: "Name your references",
        body: "Up to 10 images can guide a run. Naming each reference in the prompt (subject, pack, texture) beats describing it from scratch.",
      },
      {
        title: "Set the ratio first",
        body: "The model accepts a ratio or auto and takes no pixel dimensions. 21:9 is supported.",
      },
      {
        title: "Check every label at 100%",
        body: "Dense small text renders better than the previous Kling image line, but every label still needs a 100% check.",
      },
    ],
    limits: [
      {
        title: "2K and 4K here, 8K upstream",
        body: `APIMart lists 8K for this model; Berryon exposes 2K and 4K. Both cost ${klingImagePrice} per image.`,
      },
      {
        title: "Stills only",
        body: "This is Kling's image model. Kling video generation lives in the video routes; the two are priced separately.",
      },
      {
        title: "No series mode yet",
        body: "APIMart can return a related set of 2–4 images in series mode. Berryon sends normal runs of up to four images instead.",
      },
      {
        title: "Long images are another model",
        body: "Generate e-commerce detail pages and webpage images with Kling Image 4.0 Long Image on Berryon.",
        href: "/kling-image-4-0-long-image",
      },
    ],
    referenceLinks: [
      {
        source: "Kling",
        title: "Kling Image 4.0",
        href: "https://kling.ai/dev/model/image",
        note: "Official model page and API price list for the image line.",
      },
      {
        source: "APIMart",
        title: "Kling Image 4.0 API",
        href: "https://docs.apimart.ai/en/api-reference/images/kling-v4-image/generation",
        note: "The route Berryon uses: 2K/4K/8K, 10 references, ratio-only sizing.",
      },
    ],
    relatedTools: ["ai-background-remover", "ai-image-upscaler"],
    relatedPrompts: [],
    proofs: [
      {
        id: "hero-wide",
        src: "/kling-image-4-0/hero-wide.webp",
        width: 1200,
        height: 678,
        aspectRatio: "16:9",
        title: "A camera, lit like a product",
        caption: "Brushed aluminium, matte body, dark walnut. One 2K still, no reference images.",
        prompt:
          "A wide cinematic product scene: a matte black camera body and a brushed aluminium lens on a dark walnut table, warm rim light, deep shadows, shallow depth of field, photoreal commercial photography, no text, no logos.",
      },
      {
        id: "beauty-set",
        src: "/kling-image-4-0/beauty-set.webp",
        width: 1200,
        height: 1200,
        aspectRatio: "1:1",
        title: "Beauty still life at 1:1",
        caption:
          "Frosted glass, a dish of cream, one orchid. Soft side light, clean contact shadows, no retouching.",
        prompt:
          "A premium skincare still life: a frosted glass serum bottle, a ceramic dish with cream, and a single white orchid on warm travertine, soft side light, subtle shadows, editorial beauty photography, no text, no logos.",
      },
      {
        id: "dense-poster",
        src: "/kling-image-4-0/dense-poster.webp",
        width: 1200,
        height: 1593,
        aspectRatio: "3:4",
        title: "Poster text, spelled as asked",
        caption:
          "Title, three body lines, four session times, and a footer. Every line came back as prompted at 2K.",
        prompt:
          'A dense event poster titled "KLING IMAGE 4.0" in bold condensed type, followed by three short paragraphs of 8pt English body copy about lighting and material studies, a stacked list of four session times "10:00", "12:30", "15:00", "17:30", and a footer line "STUDIO B · FREE ENTRY". Deep teal and warm sand palette, fine paper grain, every line spelled exactly as given, no extra words, no logos.',
      },
    ],
    faqs: [
      {
        question: "What does Berryon expose for Kling Image 4.0?",
        answer: `2K and 4K, one to four images per request, up to 10 reference images, and the ratios auto, 16:9, 9:16, 1:1, 4:3, 3:4, 3:2, 2:3, and 21:9. Sign in; each image costs ${klingImagePrice}.`,
      },
      {
        question: "Is this the same model as Kling video?",
        answer:
          "No. Kling Image 4.0 generates stills. Kling's video models are separate routes with separate pricing.",
      },
      {
        question: "Why is 8K missing?",
        answer: `APIMart lists 2K, 4K and 8K for this model. Berryon exposes 2K and 4K; both cost ${klingImagePrice} per image.`,
      },
      {
        question: "Does it return a related set of images?",
        answer:
          "APIMart supports a series mode of 2–4 related images. Berryon sends normal runs of up to four images, so each result is independent.",
      },
    ],
    seo: {
      title: "Kling Image 4.0: Product Detail, Dense Text & 21:9 | Berryon",
      description: `Kling Image 4.0 on the Berryon canvas: stills at 2K or 4K, up to 10 reference images, dense small text, and 21:9 frames. ${klingImagePrice} per image.`,
      canonicalPath: "/kling-image-4-0",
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
        title: "Describe the motion as well as the style",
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
    if (!copy) return page;
    const proofs = page.proofs.map((proof) => {
      const localized = copy.proofs?.find((candidate) => candidate.id === proof.id);
      return localized ? { ...proof, title: localized.title, caption: localized.caption } : proof;
    });
    return modelPageSchema.parse({
      ...page,
      ...copy,
      proofs,
      seo: { ...page.seo, ...copy.seo },
    });
  });
}

export function getModelPageBySlug(slug: string, locale: MarketingLocale = DEFAULT_LOCALE) {
  return getLocalizedModelPages(locale).find((page) => page.slug === slug);
}
