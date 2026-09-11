export const enImageLayerSeparatorCopy = {
  seoTitle: "Image to Layers AI — Extract Editable PNG Layers | Berryon",
  seoDescription:
    "Convert a JPG, PNG, or WebP image to editable AI layers online. Preview transparent PNG layers, download a ZIP, or keep editing in Berryon.",
  eyebrow: "AI LAYER EXTRACTOR",
  h1Lead: "Image to layers AI.",
  h1Accent: "Flat image in. Editable layers out.",
  lede: "Convert a JPG, PNG, or WebP image into separate background, subject, product, prop, and foreground layers. Preview the transparent PNG output before downloading the complete ZIP or continuing on the canvas.",
  primaryCta: "Separate an image · first split free",
  secondaryCta: "Inspect real layer output ↓",
  outputAriaLabel: "Image layer separator output",
  outputs: [
    ["01", "Transparent elements", "Subjects and objects become independent image layers."],
    ["02", "Reconstructed background", "Hidden regions are filled so foreground layers can move."],
    ["03", "Placement metadata", "Each layer keeps its order and position on the working canvas."],
    ["04", "Portable downloads", "Save one layer or the complete PNG stack as a ZIP archive."],
  ],
  stats: [
    ["2–17", "automatic layers", "Supported by the current production endpoint"],
    ["tested", "layers in real tests", "Across published source images"],
    ["PNG + ZIP", "portable output", "Download one layer or the complete result"],
  ],
  outputEyebrow: "REAL OUTPUT, NOT A MOCKUP",
  outputTitle: "One source becomes a usable layer stack.",
  outputBody:
    "This product still life returned seven useful layers: the base scene, curtain, marble surface, glasses, two bottles, and cream jar. The transparent objects remain separate from the reconstructed background.",
  whatEyebrow: "WHAT THIS TOOL ACTUALLY DOES",
  whatTitle: "More than a cutout. Less than recovered source files.",
  whatItems: [
    {
      title: "Layer separation vs. background removal",
      body: "A background remover usually gives you one isolated subject. This workflow returns several independent visual units plus a clean background. If one cutout is all you need, use the simpler AI background remover instead.",
      linkHref: "/ai-background-remover",
      linkLabel: "Open AI Background Remover",
    },
    {
      title: "Editable reconstruction vs. original PSD",
      body: "The original hidden layers are gone once an image is flattened. AI infers a new semantic stack and reconstructs pixels that were covered. The result is designed for editing, not forensic recovery.",
    },
    {
      title: "Automatic count vs. forcing arbitrary layers",
      body: "The model chooses a useful count from the image structure instead of inventing empty or redundant layers to hit a fixed number. Clear visual boundaries usually produce the strongest output.",
    },
  ],
  jobsEyebrow: "WHEN LAYERS CHANGE THE JOB",
  jobsTitle: "Start with the edit you need to make.",
  jobs: [
    [
      "Product campaigns",
      "Move a product, swap the backdrop, or reuse isolated props across seasonal ads.",
    ],
    [
      "Posters and thumbnails",
      "Separate the subject, title region, decorations, and background before changing the layout.",
    ],
    [
      "Motion and parallax",
      "Turn foreground, midground, and background elements into independent animation assets.",
    ],
    [
      "AI image refinement",
      "Fix one generated element without asking the model to redraw the entire composition.",
    ],
  ],
  workflowEyebrow: "CANVAS WORKFLOW",
  workflowTitle: "Generate, compare, split, then hand off.",
  workflowBody:
    "A flattened JPG does not contain its old Photoshop stack. Seedream 5.0 Pro Layerize infers a new semantic stack. Berryon runs the production model, places returned layers back on the infinite canvas, and lets you download PNG or ZIP. First successful split is free for eligible accounts. Do not treat reconstructed backgrounds as forensic evidence.",
  workflowSteps: [
    [
      "Drop a still on the board",
      "Use a packshot you already have, or generate one with GPT Image 2 or Nano Banana 2 and keep it on the same artboard.",
    ],
    [
      "Run Split Layers",
      "Use this page first, or run the canvas Split Layers action on the selected still.",
    ],
    [
      "Review every transparent PNG",
      "Discard junk layers. Fine hair, glass, logos, and tiny type need a closer look.",
    ],
    [
      "Recompose in place",
      "Swap the backdrop, move props, hide a title block, or crop — layers land as separate canvas objects.",
    ],
    [
      "Optional restore",
      "The model may normalize the canvas and crop objects, so small objects have fewer pixels than the source. Upscale important cropped layers when delivery needs more resolution.",
    ],
    [
      "Optional motion test",
      "Hand a new hero to Seedance 2.0. The public video page is still Seedance 2.0, not 2.5.",
    ],
  ],
  workflowLinks: [
    { href: "/gpt-image-2", label: "Generate with GPT Image 2" },
    { href: "/nano-banana-2", label: "Generate with Nano Banana 2" },
    { href: "/seedream-5-pro-layerize", label: "Read the four published tests" },
    { href: "/seedance-2-0", label: "Motion-test with Seedance 2.0" },
    { href: "/prompts", label: "Product still prompts" },
    { href: "/pricing", label: "Credits and pricing" },
  ],
  modelEyebrow: "CURRENT PRODUCTION MODEL",
  modelTitle: "The tool is currently powered by Seedream 5.0 Pro Layerize.",
  modelBody:
    "We publish the model name because output quality, layer count, reconstruction behavior, and resolution can change by provider. The separate model page contains our API route, four test cases, observed limits, and source references. Credit ByteDance Seedream 5.0 Pro — Berryon did not invent Layerize. Berryon is a place to run it, inspect it, and keep working.",
  modelCta: "Read the Seedream Layerize tests →",
  faqEyebrow: "IMAGE LAYER SEPARATOR FAQ",
  faqTitle: "Before you turn one image into many layers",
  faqBody:
    "Practical answers about layer extraction, background reconstruction, downloads, image quality, and what AI can honestly recover.",
  faqChips: ["AI layer extractor", "Transparent PNG layers", "Reconstructed background"],
  faqs: [
    {
      question: "What is an AI image layer separator?",
      answer:
        "An AI image layer separator analyzes one flat image and returns multiple useful visual parts, such as subjects, products, props, text regions, foreground details, and a reconstructed background. Each returned element can be edited or downloaded separately.",
    },
    {
      question: "How is layer separation different from background removal?",
      answer:
        "Background removal usually isolates one foreground subject. Image layer separation creates a deeper stack with several independent elements and a usable background, so you can move, hide, replace, or export more than one part of the scene.",
    },
    {
      question: "Does it restore my original Photoshop layers?",
      answer:
        "No. A flattened image does not contain its original hidden layer structure. The model infers a useful new layer stack and generates pixels that were hidden behind foreground objects. Treat it as an editable reconstruction, not forensic recovery.",
    },
    {
      question: "How many image layers will I get?",
      answer:
        "The layer count is automatic and follows the visual structure of the source. The fal endpoint documents 2 to 17 layers per call. Our four published examples returned 5, 7, 8, and 10 layers.",
    },
    {
      question: "Can I download the extracted layers?",
      answer:
        "Yes. Download an individual transparent layer as a PNG, save the complete result as a ZIP archive with a layer manifest, or keep the layers as objects on the canvas.",
    },
    {
      question: "Is the first split free?",
      answer:
        "The first successful split is free for eligible accounts. After that, paid runs reserve up to 32 credits and charge for layers created; unused reserved credits are returned. Confirm the live offer on this page and on /pricing before you budget a campaign.",
    },
    {
      question: "Can I separate an image into layers online on this page?",
      answer:
        "Yes. Upload a PNG, JPG, or WebP image up to 20 MB, sign in when you start the task, and the tool returns the separated layers directly on this page. The image stays local until the split starts.",
    },
    {
      question: "How do I convert an image to layers?",
      answer:
        "Upload one flattened JPG, PNG, or WebP image, run the AI layer separation, then review the reconstructed background and transparent object layers. Download individual PNG files or the complete layer stack as a ZIP.",
    },
    {
      question: "Can I turn a JPG into layers?",
      answer:
        "Yes. A JPG can be analyzed and rebuilt as a new semantic layer stack. Because JPG files do not contain original layer data, the returned layers are an AI reconstruction rather than recovered source layers.",
    },
    {
      question: "Why can an extracted layer have fewer pixels than my source image?",
      answer:
        "The model can normalize the working canvas and crop each transparent object to its useful bounds. Small objects therefore need fewer pixels than the full source image. Upscale important outputs when the final delivery needs more resolution.",
    },
  ],
  closeEyebrow: "FIRST SUCCESSFUL SPLIT IS FREE",
  closeTitle: "Give the image its working parts back.",
  closeBody:
    "Upload one image, review every returned layer, and keep only the assets that make the next edit easier.",
  closeCta: "Separate an image now ↑",
} as const;

export const enSeedreamLayerizeCopy = {
  seoTitle: "Seedream 5.0 Pro Layerize: API Tests & Output | Berryon",
  seoDescription:
    "Explore Seedream 5.0 Pro Layerize API output, automatic layer counts, transparent elements, reconstructed backgrounds, real tests, and practical limits.",
  eyebrow: "NEW · AI IMAGE LAYERING",
  h1Lead: "Seedream 5.0 Pro Layerize.",
  h1Accent: "One image. Editable layers.",
  ledeBefore:
    "Seedream 5.0 Pro Layerize is an AI image layer separator that turns a flat image into a reconstructed background and independent transparent elements. We tested it on real product photos, posters, scenes, and information design. For the tool-first workflow, open the",
  ledeLinkLabel: "AI Image Layer Separator",
  ledeAfter: ".",
  primaryCta: "Open layer separator · first split free",
  secondaryCta: "See all real tests ↓",
  factDetails: [
    ["2–17", "layers per API call", "Documented by the fal endpoint"],
    ["tested", "layers in our live tests", "Across successful inputs"],
    ["1st free", "successful split in Berryon", "Then billed by layers created"],
  ],
  exampleNotes: {
    "skincare-reflections":
      "Three cosmetic products, tinted sunglasses, marble surface, velvet curtain, and reconstructed base scene became seven independently usable layers.",
    "creative-workspace":
      "The camera, coffee cup, laptop, two notebooks, grid note, pencil, and clean desk background became eight layers.",
    "great-wave":
      "The model separated Hokusai's main wave, lower wave, ocean, Mount Fuji, inscription, three boats, and sky into ten semantic art layers.",
    "apollo-11":
      "Astronaut, flag, lunar module, deep space, and reconstructed lunar surface became five distinct documentary-photo layers.",
  },
  decomposeEyebrow: "NOT JUST A CUTOUT",
  decomposeTitle: "It decomposes the scene, not just the subject.",
  decomposeItems: [
    {
      number: "01",
      title: "Understands useful visual units",
      body: "In our poster test, the model returned the title, subtitle, three design cards, footer, and decorative sparkles separately. It did not simply create foreground and background masks.",
    },
    {
      number: "02",
      title: "Reconstructs what was hidden",
      body: "The background layer is completed behind removed objects. That makes repositioning possible, but the filled region is generated content and should be reviewed rather than treated as ground truth.",
    },
    {
      number: "03",
      title: "Returns placement, not a PSD dependency",
      body: "Each transparent layer includes its stacking order and bounding box. Berryon uses that metadata to place editable images on the canvas; PSD export is optional post-processing.",
    },
  ],
  testsEyebrow: "REAL API OUTPUTS",
  testsCountLabel: "iconic images",
  testsLayersLabel: "useful layers",
  testsBodyBefore: "Every example below came from the production fal route",
  testsBodyAfter:
    "with safety checks enabled. Each foreground element is shown on transparency, with the reconstructed background kept separate below. Published test date: August 14, 2026.",
  limitsEyebrow: "HONEST LIMITS",
  limitsTitle: "Powerful for editing. Not forensic extraction.",
  limitsBody:
    "Published test date: August 14, 2026. The previews use 1K mode and WebP copies of the transparent PNG results for faster page loading. Charged by layers created; paid runs reserve up to 32 credits and unused credits are returned — re-check live copy before you budget.",
  limits: [
    {
      title: "Output resolution can change",
      body: "The model normalizes its canvas and crops individual objects. Important layers may need a higher-quality run or upscaling for final delivery.",
    },
    {
      title: "Background fill is generated",
      body: "Pixels hidden behind a removed subject never existed in the source. The clean background is a plausible reconstruction, not recovered evidence.",
    },
    {
      title: "Some inputs are rejected",
      body: "Our safety-enabled tests also encountered provider validation failures on ordinary-looking images. Production UI needs a clear retry and fallback path.",
    },
    {
      title: "Fine details still need review",
      body: "Check hair, glass, reflections, tiny typography, logos, and precise product edges before using a separated layer in final artwork.",
    },
  ],
  sourcesEyebrow: "PRIMARY SOURCES",
  sourcesTitle: "What is official, and what we observed.",
  seedSourceTitle: "Seedream 5.0 Pro official model page ↗",
  seedSourceBody:
    "Official capability page describing interactive editing and support for layer separation.",
  apimartSourceTitle: "Seedream Layerize endpoint ↗",
  apimartSourceBody:
    "Provider schema, transparent-layer output, 2–17 layer range, and API pricing.",
  faqEyebrow: "SEEDREAM LAYERIZE FAQ",
  faqTitle: "Questions before you split an image into layers",
  faqBody:
    "Short answers based on the official model page, the fal API schema, and our published production-route tests.",
  faqChips: ["Automatic layer count", "Transparent image layers", "Reconstructed background"],
  faqs: [
    {
      question: "What is Seedream 5.0 Pro Layerize?",
      answer:
        "It is the layer-separation capability of ByteDance Seedream 5.0 Pro. The APIMart API model seedream-5-0-pro accepts a finished image and returns a reconstructed background plus independent foreground elements with transparency and placement metadata.",
    },
    {
      question: "How many layers does Seedream 5.0 Pro return?",
      answer:
        "The fal endpoint documents 2 to 17 layers per call. The count is automatic, not a fixed number. Our four published tests returned 7, 8, 10, and 5 layers.",
    },
    {
      question: "Is this the same as background removal?",
      answer:
        "No. Background removal usually returns one subject mask. Layerize can separate several subjects, scene regions, text blocks, cards, reflections, and a reconstructed background into multiple editable visual layers.",
    },
    {
      question: "Does the API return a PSD file?",
      answer:
        "The important output is the set of transparent image layers and their positions. Turning those assets into PSD, canvas objects, or another layered format is a mechanical export step. Berryon places the returned layers directly onto the canvas.",
    },
    {
      question: "Can I download the separated image layers?",
      answer:
        "Yes. The Image Layer Separator tool lets you download each returned layer as a PNG or download the complete result as a ZIP archive with a layer manifest.",
    },
    {
      question: "Is the first split free?",
      answer:
        "First successful split is free for eligible accounts. After that, paid runs reserve up to 32 credits and charge for layers created. Check the current offer in the Image Layer Separator tool before starting.",
    },
    {
      question: "Are the separated layers pixel-perfect copies?",
      answer:
        "Not always. This is semantic image decomposition with background reconstruction. Hidden regions are generated, fine edges can change, and output dimensions may be normalized to the selected model resolution. Review critical labels, faces, and product geometry.",
    },
    {
      question: "Can every image be split into layers?",
      answer:
        "No. Some images may be rejected by provider validation or produce an unhelpful decomposition. Clear subjects, separable objects, graphic panels, and strong visual boundaries tend to work better than ambiguous or heavily blended compositions.",
    },
  ],
  closeEyebrow: "FIRST SUCCESSFUL SPLIT IS FREE",
  closeTitle: "Bring your flat image back into an editable workflow.",
  closeBody:
    "Open Image Layer Separator and upload your image. Download each transparent layer separately or save the complete result as a ZIP archive.",
  closeCta: "Open Image Layer Separator →",
} as const;
