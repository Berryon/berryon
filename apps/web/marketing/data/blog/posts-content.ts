import type { BlogPost } from "./posts";
import { comparisonBlogPosts } from "./posts-comparisons";

export const contentBlogPosts: readonly BlogPost[] = [
  ...comparisonBlogPosts,
  {
    slug: "gpt-image-2-0-release",
    title: "GPT Image 2 in practice: writing briefs that hold structure, lighting, and type",
    description:
      "Field notes from running GPT Image 2 on packshots, architectural stills, and posters: prompt structure, lettering limits, and when High quality pays off.",
    date: "2026-11-18",
    readingTime: "6 min read",
    category: "Model guides",
    author: { name: "Berryon Design & Model Ops", role: "Image Model Evaluation" },
    testedOn: "GPT Image 2 · Low / Medium / High quality across 6 ratios · Berryon Canvas",
    cover: "/gpt-image-2/fog-overpass-poster.webp",
    coverAlt: "Foggy overpass campaign still generated with GPT Image 2 on Berryon",
    sections: [
      {
        paragraphs: [
          "OpenAI's ChatGPT Images 2.0 release—exposed on Berryon as GPT Image 2—was the point where image prompts stopped behaving like tag clouds and started behaving like real art-direction briefs. If you feed it vague buzzwords ('ultra-detailed, cinematic lighting, 8k'), it still gives you generic stock polish. If you tell it where the key light sits, what the floor is made of, and what must stay out of frame, it actually listens.",
          "We ran dozens of product, editorial, and poster briefs through GPT Image 2 on Berryon before putting it on the homepage. Below are the habits that reliably produced publishable frames—and the two spots where we still intervene manually.",
        ],
      },
      {
        heading: "Treat the prompt like a studio call sheet",
        paragraphs: [
          "The biggest jump in hit rate came when we stopped writing mood adjectives first and started opening every prompt with the physical deliverable, the subject's concrete construction, and the lighting rig.",
          "Look at the sneaker still below: instead of asking for 'a cool futuristic shoe ad', the prompt specifies cherry-lacquer leather, cream midsoles, a wet black acrylic cube, a hard beauty-dish key light, and a razor rim light.",
        ],
        image: {
          src: "/gpt-image-2/volt-lane-sneakers.webp",
          alt: "Cherry-lacquer sneakers resting on wet black acrylic under hard studio lighting, generated with GPT Image 2",
          caption:
            "GPT Image 2 commercial packshot test: specific surface materials (lacquer leather, wet black acrylic) and light modifiers (beauty dish + rim light) drive realism far better than quality buzzwords.",
          aspectRatio: "4/3",
        },
        promptCard: {
          label: "Studio packshot brief",
          model: "GPT Image 2",
          params: "4:3 · Medium (8 credits)",
          prompt:
            'Commercial packshot of an original racing sneaker named "VOLT LANE": low-top sneakers in cherry-lacquer leather with cream midsoles, charcoal gum outsoles, and a small cream woven tongue tag reading VOLT LANE. Resting on a wet black acrylic cube under a hard beauty-dish key light and razor rim light, deep shadow, luxury ecommerce crop. Visible stitching and material texture. No real brand logos, no extra text, no watermark.',
          note: "Naming the exact woven tongue tag text kept the model from inventing fake side logos.",
        },
      },
      {
        heading: "Quality tiers: don't burn High quality on exploration",
        paragraphs: [
          "On Berryon's GPT Image 2 route, Low costs 2 credits, Medium costs 8, and High ranges from 24 to 30 depending on crop. In our own production runs, jumping straight to High on Prompt #1 is almost always wasted spend.",
          "Composition problems do not fix themselves at higher quality. We run Low or Medium until the camera angle, silhouette, and negative space are locked, then switch to High (or move to the canvas for up to four variants and custom W×H dimensions) only on the winning brief.",
        ],
      },
      {
        heading: "Where rendered type still needs a human eye",
        paragraphs: [
          "Short hero words—like the painted concrete title 'AFTER MIDNIGHT' on the overpass cover above, or a woven tongue tag—now land accurately on most runs. Where GPT Image 2 still trips is dense secondary copy: ingredient lists, multi-line dates, tiny disclaimers, or tight kerning at small sizes.",
          "Our rule for client work is simple: let the model render large display lettering to test scale and placement, or explicitly reserve an empty wall/plaster zone and set critical type cleanly in Figma or on the canvas.",
        ],
        callout: {
          label: "Canvas vs. public page",
          body: "The public GPT Image 2 page runs fast single-image text-to-image tests across six standard ratios. When you need reference-image edits, custom pixel dimensions, or four-up comparisons, continue on the Berryon canvas.",
        },
      },
    ],
    cta: {
      heading: "Run your own brief on GPT Image 2",
      body: "Test Low, Medium, or High stills right on the model page, or open the canvas for reference edits and multi-output comparisons.",
      primaryLabel: "Open GPT Image 2",
      primaryHref: "/gpt-image-2",
      secondaryLabel: "Compare with Nano Banana 2",
      secondaryHref: "/gpt-image-2-vs-nano-banana-2",
    },
    related: [
      ["GPT Image 2 model page", "/gpt-image-2"],
      ["GPT Image 2.5 model page", "/gpt-image-2-5"],
      ["Prompt library", "/prompts"],
      ["Seedream 5.5 field notes", "/blog/seedream-5-5-release"],
    ],
  },
  {
    slug: "seedream-5-5-release",
    title: "We ran 3 rounds of consecutive edits on Seedream 5.5 — here is what held up",
    description:
      "Hands-on notes from Seedream 5.5 editing and dense typography tests: keeping untouched regions locked across rounds, small-text limits, and Layerize.",
    date: "2026-11-18",
    readingTime: "6 min read",
    category: "Model guides",
    author: { name: "Berryon Design & Model Ops", role: "Image Model Evaluation" },
    testedOn: "Seedream 5.5 · 1K & 2K multi-round canvas edits · Nov 2026",
    cover: "/seedream-5-5/edit-round-2.webp",
    coverAlt: "Second-round Seedream 5.5 edit on the Berryon canvas",
    sections: [
      {
        paragraphs: [
          "Most image models look impressive on Round 1 and quietly fall apart by Round 3. You ask to warm up the lighting or swap a prop, and somehow the product silhouette thins out, the camera shifts five degrees, and crisp lettering melts into gibberish.",
          "That exact drift problem is why we put ByteDance's Seedream 5.5 through a sequential three-round edit stress test as soon as we wired it into Berryon. Instead of repeating release notes, here is what actually survived—and where you still have to be disciplined.",
        ],
      },
      {
        heading: "Rounds 1 to 3: isolating one change per pass",
        paragraphs: [
          "Starting from a single clean source frame, we stepped through three successive edits—feeding each approved round back in as the reference for the next. As long as each round asked for one concrete visual change (environment/material first, lighting/accent second, final detail third), untouched geometry stayed remarkably stable.",
        ],
        comparison: {
          before: {
            src: "/seedream-5-5/edit-source.webp",
            alt: "Original source image before Seedream 5.5 multi-round edits",
            label: "Source frame",
          },
          after: {
            src: "/seedream-5-5/edit-round-1.webp",
            alt: "First-round Seedream 5.5 edit preserving source layout",
            label: "Round 1 · Controlled first edit",
          },
          caption:
            "Round 1 establishes the primary visual change while holding the underlying composition steady.",
        },
      },
      {
        heading: "Pushing into Round 2 and Round 3 without compounding drift",
        paragraphs: [
          "Where users get burned is stacking three requests into one turn ('change the stone surface, rewrite the subtitle, and pull the camera back'). Once you combine geometry shifts with copy edits, error rates jump immediately. Splitting them into discrete rounds takes ten extra seconds and lets you roll back to the previous canvas card if a pass overshoots.",
        ],
        comparison: {
          before: {
            src: "/seedream-5-5/edit-round-2.webp",
            alt: "Second-round Seedream 5.5 edit on Berryon",
            label: "Round 2 · Secondary refinement",
          },
          after: {
            src: "/seedream-5-5/edit-round-3.webp",
            alt: "Third-round Seedream 5.5 edit maintaining untouched elements",
            label: "Round 3 · Final pass without losing structure",
          },
          caption:
            "Keeping every round side by side on the canvas makes it obvious immediately if fine details start softening.",
        },
      },
      {
        heading: "Dense small text: genuinely better, still not print-final",
        paragraphs: [
          "Seedream 5.5 handles denser small typography—poster sub-blocks, schedule rows, packaging secondary lines—noticeably better than earlier generations. For pitch decks and layout approval mocks, that saves a huge amount of manual comping.",
          "Still, treat generated small print as a layout comp rather than final artwork whenever a typo costs money (prices, SKUs, dates, or legal lines). Zoom to 100% and proof every line before shipping.",
        ],
        image: {
          src: "/seedream-5-5/text-poster.webp",
          alt: "Poster with dense small typography generated by Seedream 5.5",
          caption:
            "Seedream 5.5 typography stress test: multi-tier hierarchy holds together far better than 4.x models, though tiny lines still warrant a 100% zoom proof.",
          aspectRatio: "3/4",
        },
      },
      {
        heading: "Two architectural details worth knowing before you run it",
        bullets: [
          "Up to 10 references on the canvas, 1K or 2K output: start at 1K while dialing in your edit sequence, then move to 2K or upscale the approved round rather than re-rolling from scratch.",
          "5.5 is not a Pro layer-separation release: Seedream 5.5 can output RGBA at the model level, but Berryon's route returns a standard flat image. For transparent cutouts use Background Remover, and for multi-object semantic layers Berryon intentionally keeps Seedream 5.0 Pro on the Layerize tool.",
        ],
      },
    ],
    cta: {
      heading: "Try multi-round editing on Seedream 5.5",
      body: "Generate a starting frame on the model page, then keep every edit round side by side on the Berryon canvas.",
      primaryLabel: "Open Seedream 5.5",
      primaryHref: "/seedream-5-5",
      secondaryLabel: "Explore Layerize (5.0 Pro)",
      secondaryHref: "/seedream-5-pro",
    },
    related: [
      ["Seedream 5.5 model page", "/seedream-5-5"],
      ["Seedream 5.0 Pro", "/seedream-5-pro"],
      ["Seedream 4.5", "/seedream-4-5"],
      ["GPT Image 2 field notes", "/blog/gpt-image-2-0-release"],
    ],
  },
  {
    slug: "ideogram-4-5-review",
    title:
      "Ideogram 4.5 review: where integrated typography shines—and where we still switch tools",
    description:
      "A practical review of Ideogram 4.5 on Berryon: display headlines in poster layouts, precise reference edits, and the edge cases where text still drifts.",
    date: "2026-11-18",
    readingTime: "6 min read",
    category: "Model guides",
    author: { name: "Berryon Design & Model Ops", role: "Typography & Graphic Systems" },
    testedOn: "Ideogram 4.5 · 1K/2K poster & reference color-edit passes · Nov 2026",
    cover: "/model-profiles/ideogram-4-5-type-poster.webp",
    coverAlt: "Type-led exhibition poster generated with Ideogram 4.5 on Berryon",
    sections: [
      {
        paragraphs: [
          "Plenty of image models can now spell a single bold word. Ideogram's real edge has always been typographic taste—how letterforms lock into a grid, interact with an illustration, and carry visual hierarchy without looking pasted on afterward.",
          "With Ideogram 4.5 live on Berryon, we tested both its bread-and-butter (type-led exhibition posters) and its newer high-precision reference edit flow. Here is where it genuinely beats general-purpose photo models, and where we still keep expectations realistic.",
        ],
      },
      {
        heading: "Best use case: when the headline IS the composition",
        paragraphs: [
          "If a poster only needs a photograph with a generic sans-serif title slapped on top, you do not need Ideogram—generate a clean photo and type the title in Figma. Reach for Ideogram 4.5 when the lettering itself needs to weave around objects, adopt a tactile print finish, or anchor an asymmetric editorial grid.",
          "Short, deliberate copy wins every time. Give the exact text in quotes, state the line breaks, and define the hierarchy between primary title and supporting line.",
        ],
        promptCard: {
          label: "Exhibition poster structure",
          model: "Ideogram 4.5",
          params: "3:4 · 2K",
          prompt:
            'Flat Swiss-editorial exhibition poster on warm uncoated ivory stock. Set "FORM & LIGHT" in oversized condensed charcoal sans-serif across the top two-thirds, with "OCT 14 — NOV 28" in small crisp type flush left below. Anchor the lower right with one bold cobalt-blue geometric ceramic vessel casting a sharp diagonal shadow. Generous negative space, subtle offset ink grain, full-bleed print with no frame or wall mockup.',
          note: "Quoting exact strings and specifying line placement drastically reduces phantom filler words.",
        },
      },
      {
        heading: "Reference edits: locking framing while shifting color and finish",
        paragraphs: [
          "On the Berryon canvas, Ideogram 4.5 accepts a primary edit image (first in reference order) plus up to four supporting references. In high-precision mode, it respects the primary source's framing and proportions while letting you re-direct colorway, print medium, or background mood.",
        ],
        comparison: {
          before: {
            src: "/model-profiles/ideogram-4-5-color-source.webp",
            alt: "Source graphic before Ideogram 4.5 color-direction edit",
            label: "Primary edit source",
          },
          after: {
            src: "/model-profiles/ideogram-4-5-color-edit.webp",
            alt: "Edited graphic after Ideogram 4.5 colorway and finish shift",
            label: "Ideogram 4.5 reference edit",
          },
          caption:
            "Ideogram 4.5 reference edit pass: the core layout and silhouette stay anchored while palette and finish shift cleanly.",
        },
      },
      {
        heading: "Where we still pull Ideogram 4.5 off the job",
        bullets: [
          "Paragraphs, multi-column menus, and legal footers: even 4.5 drops letters or cramps tracking once you cross ~15–20 words of small copy.",
          "Ultra-large source files: very large uploaded references can be downscaled before editing, so inspect fine micro-details (stitching, small dials, micro-labels) against your original.",
          "Re-rolling for resolution: once a typographic layout lands cleanly at 1K, send it to the Upscaler instead of re-generating—a fresh generation almost always alters kerning or letter shapes.",
        ],
      },
    ],
    cta: {
      heading: "Build a type-led graphic with Ideogram 4.5",
      body: "Test display headlines on the Ideogram 4.5 page, or bring up to five references onto the canvas for guided edits.",
      primaryLabel: "Open Ideogram 4.5",
      primaryHref: "/ideogram-4-5",
      secondaryLabel: "Try Brutalist Poster Maker",
      secondaryHref: "/brutalist-poster-maker",
    },
    related: [
      ["Ideogram 4.5 model page", "/ideogram-4-5"],
      ["AI vintage poster maker", "/ai-vintage-poster-maker"],
      ["Brutalist poster maker", "/brutalist-poster-maker"],
      ["AI poster generator guide", "/blog/ai-poster-generator-guide"],
    ],
  },
  {
    slug: "ai-poster-generator-guide",
    title: "Three ways to make a poster with AI (without ending up with generic clip art)",
    description:
      "Photo-to-print posters, brutalist grids, and type-led Ideogram layouts solve different design jobs. Here is how to pick a lane and prep print files.",
    date: "2026-11-18",
    readingTime: "5 min read",
    category: "Tutorials",
    author: { name: "Berryon Design & Model Ops", role: "Editorial & Print Workflows" },
    testedOn: "Vintage Poster Maker · Brutalist Poster Maker · Ideogram 4.5",
    cover: "/vintage-poster/coastal-after.webp",
    coverAlt: "Coastal photo turned into a vintage travel poster on Berryon",
    sections: [
      {
        paragraphs: [
          "Most 'AI poster' results look awful for one predictable reason: people ask a single general image model to invent photography, art direction, grid layout, and five lines of event typography all in one breath. The result is usually an overcrowded fantasy illustration with crooked text.",
          "Good posters come from choosing the right starting lane before you generate a single pixel. On Berryon, poster work splits cleanly into three distinct workflows.",
        ],
      },
      {
        heading: "Match the tool to what you already have",
        table: {
          caption: "Choosing between Berryon's three poster workflows",
          headers: ["Workflow", "Start with", "Best for", "Text handling"],
          rows: [
            [
              "AI Vintage Poster Maker",
              "One real photograph",
              "Travel, food, café, and portrait posters with tactile halftone & warm paper.",
              "Keep the artwork wordless; overlay clean type afterward.",
            ],
            [
              "Brutalist Poster Maker",
              "One photo + your exact copy",
              "Gigs, exhibitions, club nights, and bold typographic statements.",
              "Browser-composed real typography—zero AI spelling errors.",
            ],
            [
              "Ideogram 4.5",
              "A written design brief",
              "Custom integrated display type where letterforms and graphics interlock.",
              "Short exact headlines (2–6 words); proof every character.",
            ],
          ],
        },
      },
      {
        heading: "Lane 1: Turning a real photo into a tactile print",
        paragraphs: [
          "When you already have a strong photograph—a coastal road, a pour-over coffee, a portrait—do not throw it away and prompt from scratch. The Vintage Poster Maker reduces the photo into limited-ink shapes, coarse halftone grain, and warm uncoated paper while keeping the actual scene recognizable.",
        ],
        comparison: {
          before: {
            src: "/vintage-poster/coastal-original.webp",
            alt: "Original coastal photograph before vintage poster conversion",
            label: "Original photo",
          },
          after: {
            src: "/vintage-poster/coastal-after.webp",
            alt: "Coastal photograph converted into a mid-century halftone print poster",
            label: "Vintage print result",
          },
          caption:
            "Starting from a real photograph locks composition and geography immediately, avoiding invented AI scenery.",
        },
      },
      {
        heading: "Lane 2: Browser-set type when dates and venues cannot misspell",
        paragraphs: [
          "If your poster carries a real venue address, ticket price, or multi-line lineup, letting a diffusion model draw the text is unnecessary risk. Tools like the Brutalist Poster Maker and Swiss Poster Maker pair high-contrast photo treatment with deterministic browser typography—meaning your copy is crisp, editable, and guaranteed spell-checked.",
        ],
        comparison: {
          before: {
            src: "/design-tools/brutalist-source.webp",
            alt: "Source photograph used in the brutalist poster maker",
            label: "Source photo",
          },
          after: {
            src: "/design-tools/brutalist-result.webp",
            alt: "Finished brutalist poster with bold stark typography and accent color",
            label: "Brutalist poster layout",
          },
          caption:
            "Local grid + real typography gives you instant control over exact copy without burning credits on spelling retries.",
        },
      },
      {
        heading: "Three print checks before sending anything to a shop",
        bullets: [
          "Lock the aspect ratio up front: designing a 1:1 square and cropping it to A3 later almost always clips the title or ruins outer margins.",
          "Upscale the approved artwork instead of regenerating: a 1K screen still looks sharp on a laptop and muddy at 18×24 inches. Run the winning file through the Upscaler so your composition stays identical.",
          "Inspect bleeds and edge contrast at 100% zoom: verify no essential lettering sits within 5–7% of the trim edge.",
        ],
      },
    ],
    cta: {
      heading: "Start your next poster in the right lane",
      body: "Transform a real photo with the Vintage Poster Maker, or compose crisp graphic typography in the Brutalist Poster Maker.",
      primaryLabel: "Open Vintage Poster Maker",
      primaryHref: "/ai-vintage-poster-maker",
      secondaryLabel: "Try Brutalist Poster Maker",
      secondaryHref: "/brutalist-poster-maker",
    },
    related: [
      ["AI vintage poster maker", "/ai-vintage-poster-maker"],
      ["Brutalist poster maker", "/brutalist-poster-maker"],
      ["Ideogram 4.5", "/ideogram-4-5"],
      ["AI image upscaler", "/ai-image-upscaler"],
      ["AI flyer generator guide", "/blog/ai-flyer-generator-guide"],
    ],
  },
  {
    slug: "flux-3-release",
    title: "FLUX.3 Image field notes: crisp materials, honest light, and clean 1K stills",
    description:
      "What stood out testing Black Forest Labs' FLUX.3 Image on architecture, textiles, rain reflections, and signage—plus how it links to canvas edits.",
    date: "2026-11-18",
    readingTime: "5 min read",
    category: "Model guides",
    author: { name: "Berryon Design & Model Ops", role: "Image Model Evaluation" },
    testedOn: "FLUX.3 Image · 1K text-to-image (8 credits) & canvas reference edits · Nov 2026",
    cover: "/flux-3/gallery-sign.webp",
    coverAlt: "Gallery wall with a berryon.ai sign, a FLUX.3 Image still",
    sections: [
      {
        paragraphs: [
          "Every image model has a default 'lighting personality'. Some push warm advertising gloss; others lean painterly even when you ask for a camera. What immediately stood out when we put Black Forest Labs' FLUX.3 Image through our studio test set was its restraint: stone looks dry and chalky, wool shows real weave, and wet concrete reflects light without turning into neon cyberpunk.",
          "On Berryon, the public FLUX.3 page generates a single 1K text-to-image still for 8 credits, while the canvas opens up reference uploads (up to ten images) and iterative edits.",
        ],
      },
      {
        heading: "Where FLUX.3 feels strongest: material honesty and architectural space",
        paragraphs: [
          "Across our four launch test stills—a gallery wall, a wool coat in a stone hall, a rain-soaked courtyard, and a woven chair—FLUX.3 consistently handled subtle mid-tones and architectural perspective better than busy multi-subject scenes.",
          "Notice on the cover still above that it also held clean wall signage ('berryon.ai') in natural perspective without forcing the rest of the room to look like an advertisement.",
        ],
        comparison: {
          before: {
            src: "/flux-3/stone-coat.webp",
            alt: "Tailored wool coat photographed inside a quiet stone hall, generated with FLUX.3 Image",
            label: "Textile & stone · Soft overcast bounce",
          },
          after: {
            src: "/flux-3/rain-court.webp",
            alt: "Rain-slick concrete courtyard with restrained architectural reflections, generated with FLUX.3 Image",
            label: "Architecture · Wet concrete & low contrast",
          },
          caption:
            "Actual 1K FLUX.3 Image outputs from Berryon's route: grounded directional light and believable surface roughness without plastic HDR polish.",
        },
      },
      {
        heading: "How to write prompts FLUX.3 responds to",
        paragraphs: [
          "FLUX.3 rewards calm, photographic specificity. Over-stuffing a prompt with ten dramatic adjectives usually muddies its best quality (clean physical light). Stick to one clear focal subject, an identifiable architectural or natural surface, and a believable camera position.",
        ],
        promptCard: {
          label: "Material still-life brief",
          model: "FLUX.3 Image",
          params: "1K · 8 credits",
          prompt:
            "Architectural interior photograph of a single woven rush-and-ash wood armchair placed off-center on honed pale limestone. Soft overcast northern window light enters from the right, throwing a gentle graduated shadow across the plaster wall. Natural 50mm perspective, authentic wood grain and fiber weave, calm uncluttered negative space, no text, no watermark.",
          note: "Specifying 'northern overcast window light' prevents the model from defaulting to harsh sunset orange.",
        },
      },
      {
        heading: "From public page to canvas references",
        paragraphs: [
          "Use the public FLUX.3 page to dial in your initial world or material study at 8 credits per 1K frame. Once one frame has the exact light and geometry you want, send it to the Berryon canvas—that is where you can attach up to ten reference images for product placement, wardrobe continuity, or multi-variant exploration, and upscale the keeper for delivery.",
        ],
      },
    ],
    cta: {
      heading: "Test FLUX.3 Image on a material or interior brief",
      body: "Generate a 1K still in seconds on the FLUX.3 page, or move to the canvas for up to ten reference inputs.",
      primaryLabel: "Open FLUX.3 Image",
      primaryHref: "/flux-3",
      secondaryLabel: "Open the canvas",
      secondaryHref: "/app",
    },
    related: [
      ["FLUX.3 Image model page", "/flux-3"],
      ["FLUX.2 model page", "/flux-2"],
      ["Prompt library", "/prompts"],
      ["Midjourney 8.2 field notes", "/blog/midjourney-8-2-release"],
    ],
  },
  {
    slug: "midjourney-8-2-release",
    title: "Midjourney 8.2 on Berryon: four-up art direction, 2K HD, and what is not supported",
    description:
      "How Midjourney 8.2, 8.1, and V7 work inside Berryon's canvas: using four candidates as a contact sheet, when 2K HD pays off, and what stays excluded.",
    date: "2026-11-18",
    readingTime: "6 min read",
    category: "Model guides",
    author: { name: "Berryon Design & Model Ops", role: "Image Model Evaluation" },
    testedOn: "Midjourney 8.2 HD (2944×1648), 8.1 HD, and V7 · Berryon Canvas",
    cover: "/changelog/v0-24-0/midjourney-v8-2.webp",
    coverAlt: "Midjourney 8.2 HD still of a red sculptural lounge chair in a white room",
    sections: [
      {
        paragraphs: [
          "Running Midjourney inside an infinite canvas feels very different from scrolling a Discord channel or a single-image generator. Every Midjourney request on Berryon returns four candidates at once—which turns each run into a miniature contact sheet you can compare right next to GPT Image 2 or FLUX.3 outputs.",
          "With versions 8.2, 8.1, and V7 all selectable on Berryon, the practical questions we get most often are: which version should I pick by default, how much does 2K HD actually matter, and which native Midjourney-app controls are missing?",
        ],
      },
      {
        heading: "V7 vs. 8.1 vs. 8.2: choosing the right version",
        paragraphs: [
          "Start on 8.2 for almost all new creative direction—cleaner surface cohesion, sharper architectural lines, and native 2K HD support (our 16:9 HD launch stills rendered at 2944×1648). Drop back to 8.1 only if you specifically want V7's slightly grittier editorial character while keeping HD resolution. V7 remains capped at 1K, so avoid it if you plan to crop aggressively or print.",
        ],
        comparison: {
          before: {
            src: "/changelog/v0-24-0/midjourney-v7.webp",
            alt: "Midjourney V7 1K output of a sculptural red chair",
            label: "Midjourney V7 (1K)",
          },
          after: {
            src: "/changelog/v0-24-0/midjourney-v8-2.webp",
            alt: "Midjourney 8.2 HD 2K output of a sculptural red chair in a bright architectural room",
            label: "Midjourney 8.2 HD (2K)",
          },
          caption:
            "Same sculptural chair concept across V7 and 8.2 HD: notice the tighter form control, cleaner daylight bounce, and higher surface fidelity in 8.2.",
        },
      },
      {
        heading: "Treat the four candidates as a diagnosis, not four finals",
        paragraphs: [
          "When all four candidates miss the mark, resist the urge to click Generate again on the exact same text. Read what all four have in common: if every frame looks too dramatic or overly stylized, flip Raw mode on; if the camera is too tight, name the distance and negative space explicitly before spending another run.",
        ],
        image: {
          src: "/midjourney/night-fashion.webp",
          alt: "Night fashion editorial still with a glowing lightbox sign and wet street reflections, generated on Midjourney 8.2 HD",
          caption:
            "Midjourney 8.2 HD (16:9, 2944×1648) launch proof on Berryon: strong color atmosphere paired with readable environmental signage.",
          aspectRatio: "16/9",
        },
      },
      {
        heading: "Supported controls vs. Midjourney-app-only features",
        table: {
          caption: "Midjourney controls available on Berryon versus Midjourney native app",
          headers: ["Control", "On Berryon Canvas", "Notes"],
          rows: [
            ["Versions 8.2, 8.1, V7", "Available", "Selectable per generation."],
            [
              "Four candidates per run",
              "Available",
              "Returned together for side-by-side selection.",
            ],
            ["HD (2K) & Raw mode", "Available", "HD applies to 8.2 and 8.1; V7 stays 1K."],
            [
              "Reference image + strength",
              "Available",
              "Use canvas references to guide mood or subject.",
            ],
            [
              "Personalization, Moodboards, Omni Reference, Edit Model",
              "Not available",
              "Do not follow external Midjourney tutorials that depend on `--oref` or native moodboards; use Berryon's canvas references or Seedream/GPT Image for targeted pixel edits.",
            ],
          ],
        },
      },
    ],
    cta: {
      heading: "Run four-up Midjourney 8.2 contact sheets on the canvas",
      body: "Compare 8.2 HD candidates side by side with other image and video models in one workspace.",
      primaryLabel: "Open Midjourney page",
      primaryHref: "/midjourney",
      secondaryLabel: "Open the canvas",
      secondaryHref: "/app",
    },
    related: [
      ["Midjourney model page", "/midjourney"],
      ["Seedream 4.5", "/seedream-4-5"],
      ["Prompt library", "/prompts"],
      ["FLUX.3 field notes", "/blog/flux-3-release"],
    ],
  },
  {
    slug: "ai-flyer-generator-guide",
    title: "Making a printable flyer with AI: aspect ratios, copy survival, and bleed checks",
    description:
      "A flyer has to survive arm's-length reading and print trim. Pick the format first, keep AI art from crowding event details, and prep print-ready files.",
    date: "2026-11-18",
    readingTime: "5 min read",
    category: "Tutorials",
    author: { name: "Berryon Design & Model Ops", role: "Editorial & Print Workflows" },
    testedOn: "Vintage Poster Maker · Brutalist Poster Maker · Berryon Canvas Upscaler",
    cover: "/vintage-poster/coffee-after.webp",
    coverAlt: "Coffee photo turned into a vintage-style flyer artwork on Berryon",
    sections: [
      {
        paragraphs: [
          "A flyer is less forgiving than a mood poster. Someone walking past a café counter gives it two seconds: what is happening, when is it, and where do I show up? If the background art is noisy or the address got garbled by an image generator, the flyer fails its only job.",
          "The cleanest way to use AI on flyers is to treat it as your illustrator and set designer—not your typesetter.",
        ],
      },
      {
        heading: "1. Decide print vs. social crop before generating",
        paragraphs: [
          "Generating a square and trying to stretch or crop it into an A5 handout later almost always amputates the subject or destroys the quiet margin where your event details belong.",
        ],
        bullets: [
          "Handouts & window flyers (A5 / A4 / US Letter): work in 3:4 or 4:5 portrait and explicitly reserve either the top third or bottom band as calm, low-detail space.",
          "Instagram feed / Xiaohongshu: 4:5 or 3:4 portrait with one unmistakable focal object readable at thumbnail scale.",
          "Stories & Reels announcements (9:16): keep every essential element inside the middle 70% of height so platform icons never cover the date.",
        ],
      },
      {
        heading: "2. Start from a real product or venue photo when you have one",
        paragraphs: [
          "For local shops, pop-ups, and coffee tastings, transforming one real photo of your actual drink, space, or pastry into a cohesive print style beats inventing generic AI stock imagery every time—customers recognize the real place immediately.",
        ],
        comparison: {
          before: {
            src: "/vintage-poster/coffee-original.webp",
            alt: "Original photograph of a coffee cup on a wooden table",
            label: "Your shop photo",
          },
          after: {
            src: "/vintage-poster/coffee-after.webp",
            alt: "Vintage print flyer artwork generated from the coffee photograph",
            label: "Print-ready artwork base",
          },
          caption:
            "Turning a real venue photo into a warm limited-ink print keeps authenticity while giving the flyer instant graphic punch.",
        },
      },
      {
        heading: "3. Keep copy short—or set exact details outside the pixel generator",
        paragraphs: [
          "If your flyer only needs a two-word punchy header ('NIGHT MARKET' or 'CUPPING LAB'), Ideogram 4.5 can integrate it directly into the art. The moment you need a street address, start time, QR code, or ticket URL, generate the artwork completely wordless with reserved negative space, then lay crisp vector text on top in the canvas, Figma, or Canva.",
        ],
        callout: {
          label: "Pre-press checklist",
          body: "Ask your print shop for exact pixel dimensions and bleed (typically 3 mm per edge). If your chosen artwork looks great at 1K on screen, run it through Berryon's Upscaler instead of regenerating—re-running the prompt changes composition and lighting.",
        },
      },
    ],
    cta: {
      heading: "Create flyer artwork from your own photo",
      body: "Turn a real photo into a tactile print base in seconds, then finish your headline and event details on the canvas.",
      primaryLabel: "Open Vintage Poster Maker",
      primaryHref: "/ai-vintage-poster-maker",
      secondaryLabel: "Upscale for print",
      secondaryHref: "/ai-image-upscaler",
    },
    related: [
      ["AI vintage poster maker", "/ai-vintage-poster-maker"],
      ["Brutalist poster maker", "/brutalist-poster-maker"],
      ["AI poster generator guide", "/blog/ai-poster-generator-guide"],
      ["AI image upscaler", "/ai-image-upscaler"],
    ],
  },
];
