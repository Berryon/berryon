export const enImageLayerSeparatorCopy = {
  seoTitle: "Image to Layers AI — Extract Editable PNG Layers | Berryon",
  seoDescription:
    "Convert a JPG, PNG, or WebP image to editable AI layers online. Preview transparent PNG layers, download a ZIP, or keep editing in Berryon.",
  eyebrow: "AI LAYER EXTRACTOR",
  h1Lead: "Image to layers AI.",
  h1Accent: "Flat image in. Editable layers out.",
  lede: "Convert a JPG, PNG, or WebP image into separate background, subject, product, prop, and foreground layers. Preview the transparent PNG output before downloading the complete ZIP or continuing on the canvas.",
  primaryCta: "Choose a model and separate an image",
  secondaryCta: "Inspect real layer output ↓",
  outputAriaLabel: "Image layer separator output",
  outputs: [
    ["01", "Transparent elements", "Subjects and objects become independent image layers."],
    ["02", "Reconstructed background", "Hidden regions are filled so foreground layers can move."],
    ["03", "Placement metadata", "Each layer keeps its order and position on the working canvas."],
    ["04", "Portable downloads", "Save one layer or the complete PNG stack as a ZIP archive."],
  ],
  stats: [
    ["2", "layer models", "Seedream Layerize + Bria AD Delayer"],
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
    "Choose a model, upload a flat image, inspect the returned layers, then download or continue editing on the canvas. Seedream offers a first successful split for eligible accounts; Bria costs 40 credits per successful split. A reconstructed layer stack is not the original Photoshop source.",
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
      "Optional HD Restore",
      "The model may normalize the canvas and crop objects, so small objects have fewer pixels than the source. Enhance important cropped layers when delivery needs more resolution.",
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
    { href: "/pricing?tab=credits", label: "Credits and pricing" },
  ],
  modelEyebrow: "CHOOSE YOUR LAYER MODEL",
  modelTitle: "Seedream for scenes. Bria for ad creatives.",
  modelBody:
    "Use Seedream 5.0 Pro Layerize for subjects, props, and backgrounds. Choose Bria AD Delayer for ads with detected text and simple design shapes. Both return results in the same tool; inspect each model’s examples and limitations before choosing.",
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
        "Layer count is automatic and depends on the model and source. Published Seedream tests have returned 4, 5, 7, 8, and 10 layers, including a reconstructed background. Bria separates ad elements and can also return detected text and design shapes.",
    },
    {
      question: "Can I download the extracted layers?",
      answer:
        "Yes. Download an individual transparent layer as a PNG, save the complete result as a ZIP archive with a layer manifest, or keep the layers as objects on the canvas.",
    },
    {
      question: "Is the first split free?",
      answer:
        "The first successful Seedream split is free for eligible accounts. Later Seedream runs reserve up to 32 credits and charge for layers created, returning unused credits. Bria costs 40 credits per successful split and has no first-split offer.",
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
        "The model can normalize the working canvas and crop each transparent object to its useful bounds. Small objects therefore need fewer pixels than the full source image. Enhance important outputs when the final delivery needs more resolution.",
    },
  ],
  closeEyebrow: "TWO MODELS, ONE LAYER WORKFLOW",
  closeTitle: "Give the image its working parts back.",
  closeBody:
    "Upload one image, review every returned layer, and keep only the assets that make the next edit easier.",
  closeCta: "Separate an image now ↑",
} as const;

export const enSeedreamLayerizeCopy = {
  seoTitle: "Seedream 5.0 Pro Layerize: Flat Image to Layers | Berryon",
  seoDescription:
    "Seedream 5.0 Pro Layerize turns a flat image into editable transparent layers and a reconstructed background. See real tests, then try Image Layer Separator.",
  eyebrow: "NEW · AI IMAGE LAYERING",
  h1Lead: "Seedream 5.0 Pro Layerize.",
  h1Accent: "Flat image in. Editable layers out.",
  ledeBefore:
    "Seedream 5.0 Pro Layerize turns one flat image into a reconstructed background and transparent layers you can edit. For the tool-first workflow, open the",
  ledeLinkLabel: "AI Image Layer Separator",
  ledeAfter: ".",
  primaryCta: "Open layer separator · first split free",
  secondaryCta: "See all real tests ↓",
  heroSourceLabel: "FLAT SOURCE",
  heroLayersLabel: "EDITABLE LAYERS",
  heroBackgroundLabel: "Reconstructed background",
  proofHandoffEyebrow: "TOOL-FIRST WORKFLOW",
  proofHandoffTitle: "Open Image Layer Separator and try Seedream Layerize.",
  proofHandoffBody:
    "The stills above are published tests. Upload your own flat image in Image Layer Separator with Seedream 5.0 Pro Layerize selected.",
  proofHandoffCta: "Open Image Layer Separator →",
  factDetails: [
    [
      "≤17",
      "layers per API call, including base",
      "APIMart: 1 base + up to 16 transparent PNG layers",
    ],
    ["tested", "layers in our live tests", "Across successful inputs"],
    ["1st free", "successful split in Berryon", "Then billed by layers created"],
  ],
  exampleNotes: {
    "watch-still-life":
      "Ran October 22, 2026. The two wristwatches became separate transparent layers, and the dark surface behind them was rebuilt. A small top-right edge fragment came back as its own layer. The filled surface is generated.",
    "creative-workspace":
      "The camera, coffee cup, laptop, two notebooks, grid note, pencil, and clean desk background became eight layers. August 14, 2026.",
    "great-wave":
      "The model separated Hokusai's main wave, lower wave, ocean, Mount Fuji, inscription, three boats, and sky into ten semantic art layers. August 14, 2026.",
    "apollo-11":
      "Astronaut, flag, lunar module, deep space, and reconstructed lunar surface became five distinct documentary-photo layers. August 14, 2026.",
  },
  cardLabels: {
    background: "Reconstructed background",
    finalHeading: "FINAL LAYERS",
    finalLayers: "final layers",
    moreLayers: "more layers",
    original: "ORIGINAL IMAGE",
    separateLayers: "separate layers",
    source: "Source:",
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
  testsEyebrow: "PUBLISHED TESTS",
  testsCountLabel: "published tests",
  testsLayersLabel: "useful layers",
  testsBodyBefore: "These published tests ran on",
  testsBodyAfter:
    "and turned each flat image into a reconstructed background plus transparent, editable layers. The watch still life ran October 22, 2026. The camera workspace, Great Wave, and Apollo 11 tests remain from August 14, 2026.",
  limitsEyebrow: "HONEST LIMITS",
  limitsTitle: "Powerful for editing. Not forensic extraction.",
  limitsBody:
    "Watch still life: October 22, 2026. Camera workspace, Great Wave, and Apollo 11: August 14, 2026. Previews use 1K mode and WebP copies of the transparent PNG results. Charged by layers created; the first successful split is free for eligible accounts, then paid runs reserve up to 32 credits and unused credits are returned.",
  limits: [
    {
      title: "Output resolution can change",
      body: "The model normalizes its canvas and crops individual objects. Important layers may need a higher-quality run or HD Restore for final delivery.",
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
    "APIMart schema, one base image plus up to 16 transparent PNG layers, and API pricing.",
  faqEyebrow: "SEEDREAM LAYERIZE FAQ",
  faqTitle: "Questions before you split an image into layers",
  faqBody:
    "Short answers based on the official model page, the APIMart API documentation, and our published production-route tests.",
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
        "The APIMart API documents one base image plus up to 16 transparent PNG layers. The useful layer count varies by image. The four tests on this page returned 4, 8, 10, and 5 layers in total, including the reconstructed background. These examples do not guarantee a layer count.",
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
    "Open Image Layer Separator with Seedream 5.0 Pro Layerize selected. Upload a flat image, then download each transparent layer or the full ZIP.",
  closeCta: "Open Image Layer Separator →",
} as const;
