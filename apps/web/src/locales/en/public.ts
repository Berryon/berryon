export const publicMessages = {
  canvasGuide: {
    useCase: "When to use it",
    startingPoint: "Where to start",
    viewOriginal: "View original image",
    completedCanvas: "Completed canvas",
    actualCanvas: "Canvas in use",
    operationRecord: "Workflow record:",
    sections: "Guide sections",
    imageTitle: "Berryon canvas workflow",
  },
  header: {
    pricing: "Upgrade plan",
    membershipComingSoon: "Upgrade plan",
    imageTools: "Image Tools",
    discord: "Discord",
    community: "Community",
    openMenu: "Open menu",
  },
  footer: {
    description:
      "Access every top AI model. Generate, compare, and refine your creative work on one infinite canvas.",
    product: "Product",
    community: "Community",
    joinDiscord: "Join Discord",
    joinCommunity: "Join Beta Community",
    legal: "Legal",
    copyright: "© {{year}} DUMBOTECH LTD. All rights reserved.",
  },
  pricingPage: {
    hero: {
      title: "Create more. Pay once.",
      description:
        "Permanent credits from $9.60 — no subscription, no expiry. Subscribe only when you want monthly credits and member benefits. Both work together.",
      creditsCta: "Buy credits",
      subscriptionCta: "See subscription plans",
    },
    trust: {
      freeCredits: "{{count}} free credits on signup",
      neverExpire: "Credits never expire",
      failedRefund: "Failed generations are refunded",
      secure: "Stripe secure checkout",
    },
    credits: {
      title: "Credit packs",
      description:
        "One-time purchase, no renewal. Credits land in your balance immediately and stay until you spend them.",
      note: "Credits add to your balance only; plan benefits stay the same.",
      unit: "credits",
      unitPrice: "{{price}} per 100 credits",
      imagesEstimate: "≈ {{standard}} standard or {{premium}} premium images",
      gifEstimate: "or ≈ {{count}} animated GIFs",
      buy: "Buy {{name}}",
      opening: "Opening checkout…",
      wantMonthly: "Want monthly credits instead? See subscription plans →",
      features: {
        permanent: "Permanent — never expires",
        anyModel: "Works with every image and video model",
        noRenewal: "No subscription, no auto-renewal",
      },
    },
    plans: {
      title: "Subscription plans",
      description:
        "Monthly credits, more storage, and higher concurrency. Renews automatically; cancel anytime.",
      monthly: "Monthly",
      annual: "Annual",
      saveBadge: "Save {{percent}}%",
      perMonth: "/mo",
      billedMonthly: "Billed monthly",
      billedAnnually: "Billed {{price}} yearly",
      saveYear: "Save {{price}} a year",
      creditsPerMonth: "{{count}} credits every month",
      imagesPerMonth: "≈ {{count}} standard images monthly",
      storage: "{{count}} GB workspace storage",
      concurrency: "{{count}} concurrent tasks",
      premiumModels: "All models, paid with credits",
      topUps: "Top-ups allowed",
      featured: "Most popular",
      cta: "Subscribe",
      note: "Credit packs only add permanent credits; they do not change plan benefits.",
      wantCredits: "Only need a one-time top-up? See credit packs →",
      taglines: {
        starter: "For testing the workflow",
        creator: "For steady content production",
        pro: "For production teams",
        studio: "For high-volume studios",
      },
    },
    outcomes: {
      title: "What 1,000 credits buys",
      description:
        "A starter pack is enough for a real batch of work. The numbers use current credit prices.",
      standard: "standard images",
      premium: "premium images",
      gif: "16-frame animated GIFs",
      note: "Estimates at current credit prices; video costs more per second.",
    },
    faq: {
      title: "Questions, answered",
      creditsGroup: "Credits",
      plansGroup: "Subscriptions",
    },
    final: {
      title: "Start with {{count}} free credits",
      description:
        "No card required to try. Buy credits only when you need more, or subscribe when creating becomes routine.",
      cta: "Open Berryon",
    },
    eyebrow: "Plans & Credits",
    modeLabel: "Purchase mode",
    title: "Choose how to buy",
    description:
      "Start creating with a one-time purchase of permanent credits, without a subscription. For regular monthly work, you can also choose a subscription. Both can be used together.",
    tabs: {
      subscription: "Subscription plans",
      credits: "Buy credits",
    },
    subscriptionSection: {
      title: "Subscription plans",
      description: "Monthly credits, higher concurrency, and more workspace storage.",
      monthlyCredits: "{{count}} credits monthly",
      storage: "{{count}} GB workspace storage",
    },
    creditSection: {
      title: "Credit packs",
      description: "One-time purchase, never expires, best for top-ups or occasional usage.",
      cta: "Buy Credits",
    },
    subscriptionCta: "Upgrade plan",
    subscriptionSecondaryCta: "Plan monthly usage",
    creditsLabel: "{{count}} credits",
    badges: {
      mostPopular: "Most Popular",
      bonus: "+{{percent}}% bonus",
      earlyBird: "Beta early-bird · {{percent}}% off",
    },
    creditPackExtras: {
      neverExpires: "Never expires",
      securePayment: "Secure payment",
    },
    creditPackNames: {
      starter: "Starter Pack",
      professional: "Standard Pack",
      enterprise: "Power Pack",
    },
    creditPackDescriptions: {
      starter: "Low-friction first purchase for trying the platform",
      professional: "Balanced pack for repeat usage",
      enterprise: "High-volume pack for power users",
    },
  },
  characterSheet: {
    eyebrow: "AI character sheet",
    title: "AI Character Sheet Generator",
    description:
      "Upload an existing character, then generate one consistent sheet with front, side, back, expressions, costume details, and palette.",
    heroAlt:
      "Anime fantasy ranger character sheet with turnaround, action poses, equipment, expressions, and palette",
    heroCaption: "Turnaround, expressions, equipment, and palette in one production reference.",
    workspaceTitle: "Build a consistent character reference",
    workspaceDescription:
      "Upload one clear character image. The prepared brief keeps identity, clothing, accessories, and scale aligned across the sheet.",
    runSettings: "GPT Image 2 · 4:5 · 1 output",
    uploadLabel: "Character reference",
    uploadHint: "PNG, JPEG, or WebP up to 20 MB",
    replaceImage: "Replace image",
    presetLabel: "Sheet format",
    promptLabel: "Generation brief",
    presets: {
      turnaround: {
        label: "Multi-view character sheet",
        prompt:
          "Use the uploaded image as the exact character reference. Create one professional character sheet with a clean full-body front view, three-quarter view, side profile, and back view, plus three facial expression close-ups and a compact costume, material, and color palette column. Keep exactly one consistent character identity across every panel. Use a neutral studio background, even lighting, clear spacing, and matching scale. Preserve the same face, hairstyle, body proportions, clothing construction, accessories, and colors in every view. Use only short readable labels: Front, 3/4, Side, Back, Expressions, Details, Palette.",
      },
    },
    generate: "Generate character sheet",
    generating: "Generating…",
    signInToGenerate: "Sign in to generate",
    signInNotice: "Your brief is saved. Sign in, then reselect the local reference image.",
    queued: "Your character sheet is queued.",
    running: "Building the views and detail callouts.",
    failed: "Generation failed. Review the input and try again.",
    resultReady: "Character sheet ready",
    download: "Download image",
    continueInCanvas: "Continue in canvas",
    uploadUnsupported: "Use a PNG, JPEG, or WebP image.",
    uploadTooLarge: "The reference image must be 20 MB or smaller.",
    uploadRequired: "Add a character reference before generating.",
    workflowTitle: "A useful sheet has one job: remove ambiguity",
    workflow: {
      reference: {
        title: "Start from one clear reference",
        body: "Use a source where the face, silhouette, clothing, and important accessories are visible.",
      },
      generate: {
        title: "Generate the complete sheet together",
        body: "Keeping all views in one request gives the model a shared identity and palette target.",
      },
      review: {
        title: "Audit every panel",
        body: "Check face, proportions, costume seams, accessories, scale, hands, and palette before reuse.",
      },
    },
    faqTitle: "Before you use the result",
    faq: {
      output: {
        question: "What does the generator create?",
        answer:
          "One structured image with front, three-quarter, side, and back views, expression close-ups, and a compact detail and palette column.",
      },
      consistency: {
        question: "How do I keep the character consistent?",
        answer:
          "Keep fixed identity cues in the brief and regenerate when the face, silhouette, clothing construction, accessories, or palette drift.",
      },
      production: {
        question: "Is the result ready for animation or 3D?",
        answer:
          "Treat it as a visual reference, not a measured orthographic drawing. Review alignment and hidden construction details before handoff.",
      },
    },
  },
  photoToCartoon: {
    eyebrow: "Photo to cartoon",
    title: "Photo to Cartoon AI Generator",
    description:
      "Upload a portrait, choose a clear visual direction, and generate a cartoon version while keeping the person and composition recognizable.",
    heroAlt: "Portrait redrawn as a polished chibi character",
    heroCaption: "Choose chibi, retro comic, or handmade clay without leaving the page.",
    workspaceTitle: "Turn one portrait into a deliberate style",
    workspaceDescription:
      "Use a clear source photo, pick the transformation you want, and edit the prepared brief before generating.",
    runSettings: "GPT Image 2 · 4:5 · 1 output",
    uploadLabel: "Source portrait",
    uploadHint: "PNG, JPEG, or WebP up to 20 MB",
    presetLabel: "Cartoon direction",
    promptLabel: "Generation brief",
    presets: {
      chibi: {
        label: "Chibi avatar",
        prompt:
          "Use the uploaded photo as the exact source. Redraw the person as a polished chibi avatar with an intentionally oversized head, compact body, rounded simplified facial geometry, expressive eyes, clean thick contours, flat color blocks, and a crisp sticker-like finish. Preserve the person's identity cues, hair, expression, clothing colors, and original setting. Keep the identity adult despite the cute proportions. Do not imitate a named character or studio, and do not make the result photorealistic.",
      },
      comic: {
        label: "Retro comic",
        prompt:
          "Use the uploaded photo as the exact source. Redraw the person, pose, clothing, and scene as a bold retro comic-book panel with heavy variable black ink contours, angular shadow shapes, Ben-Day halftone dots, screen-printed texture, a limited high-contrast palette, and expressive graphic facial planes. Preserve the person's identity cues and original composition. Keep adult proportions. Do not add speech bubbles or text, and do not make the result photorealistic.",
      },
      clay: {
        label: "Handmade clay",
        prompt:
          "Use the uploaded photo as the exact source. Rebuild the person, pose, clothing, and scene as a handmade clay stop-motion frame with matte modelling clay, visible thumb impressions and sculpting seams, hand-shaped hair, pressed clay textures, a miniature physical set, and slightly imperfect practical lighting. Preserve the person's identity cues and original composition. Keep adult proportions. Do not imitate a named studio, use smooth plastic surfaces, or make the result photorealistic.",
      },
    },
    generate: "Generate cartoon",
    generating: "Generating…",
    signInToGenerate: "Sign in to generate",
    signInNotice: "Your brief is saved. Sign in, then reselect the local source photo.",
    queued: "Your cartoon is queued.",
    running: "Redrawing the portrait in the selected style.",
    failed: "Generation failed. Review the source and try again.",
    resultReady: "Cartoon ready",
    download: "Download image",
    continueInCanvas: "Continue in canvas",
    uploadUnsupported: "Use a PNG, JPEG, or WebP image.",
    uploadTooLarge: "The source image must be 20 MB or smaller.",
    uploadRequired: "Add a source portrait before generating.",
    workflowTitle: "A style change should not erase the person",
    workflow: {
      reference: {
        title: "Use a readable portrait",
        body: "Choose a photo where the face, hair, pose, and important clothing details are visible.",
      },
      style: {
        title: "Pick one visual direction",
        body: "Chibi, comic, and clay use different shape, texture, and lighting rules. Start with one.",
      },
      review: {
        title: "Check identity and hands",
        body: "Review facial cues, hair, pose, clothing colors, hands, and background before reuse.",
      },
    },
    faqTitle: "Before you use the result",
    faq: {
      output: {
        question: "Can I cartoonize a photo on this page?",
        answer:
          "Yes. Upload a source portrait, choose a direction, edit the prepared brief, and generate one result.",
      },
      identity: {
        question: "Will the cartoon preserve identity exactly?",
        answer:
          "Stylization can shift facial proportions and small details. Review the face, hair, pose, and hands before reuse.",
      },
      rights: {
        question: "Which photos can I upload?",
        answer:
          "Use a photo you own or have permission to transform. Avoid third-party images whose rights are unclear.",
      },
    },
  },
  backgroundRemover: {
    eyebrow: "AI background remover",
    title: "AI Background Remover",
    description:
      "Upload one image, remove its background with AI, inspect difficult edges, and continue with the cutout in Berryon's canvas.",
    heroAlt: "Product bottle isolated on a transparent background",
    heroCaption: "A clean cutout keeps the product edge and label ready for a new layout.",
    workspaceTitle: "Create one reusable cutout",
    workspaceDescription:
      "Choose a clear source image. The AI operation isolates the foreground subject and returns a transparent-background result.",
    runSettings: "AI background removal · 1 output",
    uploadLabel: "Source image",
    uploadHint: "PNG, JPEG, or WebP up to 20 MB",
    run: "Remove background",
    runningAction: "Removing background…",
    signInToRun: "Sign in to remove",
    signInNotice: "Sign in, then reselect the local source image.",
    queued: "Your background-removal task is queued.",
    running: "Separating the subject from its background.",
    failed: "Background removal failed. Review the source and try again.",
    resultReady: "Cutout ready",
    download: "Download image",
    continueInCanvas: "Continue in canvas",
    uploadUnsupported: "Use a PNG, JPEG, or WebP image.",
    uploadTooLarge: "The source image must be 20 MB or smaller.",
    uploadRequired: "Add a source image before removing its background.",
    workflowTitle: "Good cutouts survive a close edge inspection",
    workflow: {
      upload: {
        title: "Upload a readable source",
        body: "Choose an image where the foreground subject is visible and not heavily cropped.",
      },
      remove: {
        title: "Run one removal task",
        body: "Berryon isolates the subject and prepares a transparent-background result.",
      },
      review: {
        title: "Check difficult boundaries",
        body: "Inspect hair, fur, glass, thin straps, soft shadows, and low-contrast edges.",
      },
    },
    faqTitle: "Before you use the cutout",
    faq: {
      files: {
        question: "Which files can I use?",
        answer:
          "Use one JPG, PNG, or WebP image up to 20 MB that you own or have permission to edit.",
      },
      credits: {
        question: "Does background removal require an account or credits?",
        answer:
          "Yes. Local preview is free, but the AI background-removal task requires sign-in and Berryon credits.",
      },
      transparent: {
        question: "Will the result have a transparent background?",
        answer:
          "The operation returns an isolated subject for a transparent-background workflow. Check it over both light and dark backgrounds.",
      },
      edges: {
        question: "Which edges are hardest to remove?",
        answer:
          "Hair, fur, glass, smoke, thin straps, spokes, shadows, and low-contrast boundaries may need manual cleanup.",
      },
      next: {
        question: "What should I do next?",
        answer:
          "Continue with the result in Berryon's canvas for layout, comparison, resizing, or further editing.",
      },
    },
  },
  imageUpscaler: {
    eyebrow: "HD Restore",
    title: "HD Restore",
    description:
      "Upload a selected image, enhance it with AI, inspect the inferred detail, and continue with the sharper result in Berryon's canvas.",
    heroAlt: "Sharper product image after AI image enhancement",
    heroCaption:
      "Image enhancement should improve usable detail, not merely make the file dimensions larger.",
    workspaceTitle: "Enhance the image worth keeping",
    workspaceDescription:
      "Choose the strongest source image first. Berryon creates a 2× enhanced result for closer review and larger exports.",
    runSettings: "HD Restore · 2× · 1 output",
    uploadLabel: "Source image",
    uploadHint: "PNG, JPEG, or WebP up to 20 MB",
    run: "Start restoration",
    runningAction: "Restoring image…",
    signInToRun: "Sign in to restore",
    signInNotice: "Sign in, then reselect the local source image.",
    queued: "Your HD Restore task is queued.",
    running: "Enhancing edges, texture, and resolution.",
    failed: "HD Restore failed. Review the source and try again.",
    resultReady: "Restored image ready",
    download: "Download image",
    continueInCanvas: "Continue in canvas",
    uploadUnsupported: "Use a PNG, JPEG, or WebP image.",
    uploadTooLarge: "The source image must be 20 MB or smaller.",
    uploadRequired: "Add a source image before restoration.",
    workflowTitle: "Larger only matters when the detail holds up",
    workflow: {
      upload: {
        title: "Upload the selected image",
        body: "Enhance the strongest candidate instead of spending credits on every rough frame.",
      },
      enhance: {
        title: "Run AI enhancement",
        body: "Berryon creates one 2× result with inferred edge and texture detail.",
      },
      review: {
        title: "Compare at full size",
        body: "Inspect faces, labels, small type, product edges, and repeated texture before export.",
      },
    },
    faqTitle: "Before you use the restored image",
    faq: {
      run: {
        question: "Can I enhance an image on this page?",
        answer:
          "Yes. Upload one image, sign in, and run an AI image enhancement task before continuing in the full canvas.",
      },
      resizer: {
        question: "Is this the same as browser resize?",
        answer:
          "No. Browser resize changes pixel dimensions locally. AI image enhancement infers detail, requires credits, and should be reviewed carefully.",
      },
    },
  },
  watermarkRemover: {
    eyebrow: "Owned image cleanup",
    title: "Proof stamps, corner logos, and PREVIEW tiles",
    description:
      "On sneaker shots, travel photos, and desk renders you own. Covered pixels are rebuilt; real labels, signatures, and copyright lines stay.",
    heroAlt: "Sneaker packshot after a red PROOF stamp was removed",
    heroCaption:
      "Draft stamps, corner logos, and tiled PREVIEW marks come off images you have rights to edit.",
    workspaceTitle: "Clean a permitted image without redesigning it",
    workspaceDescription:
      "Upload one image you own or have permission to edit. Berryon automatically finds removable review overlays and reconstructs only the covered area.",
    runSettings: "GPT Image 2 · source ratio · 1 output",
    uploadLabel: "Owned source image",
    uploadHint: "PNG, JPEG, or WebP up to 20 MB",
    automaticDescription:
      "Detection is automatic. Berryon targets temporary diagonal overlays, AI-generated corner labels, proof marks, and draft stamps while preserving creator signatures, copyright notices, stock watermarks, product labels, and intentional text.",
    generate: "Clean permitted watermark",
    generating: "Cleaning image…",
    signInToGenerate: "Sign in to clean",
    signInNotice: "Sign in, then reselect the local source image.",
    queued: "Your cleanup task is queued.",
    running: "Detecting the overlay and reconstructing covered pixels.",
    failed: "Cleanup failed. Review the source and try again.",
    resultReady: "Cleaned image ready",
    download: "Download image",
    continueInCanvas: "Continue in canvas",
    uploadUnsupported: "Use a PNG, JPEG, or WebP image.",
    uploadTooLarge: "The source image must be 20 MB or smaller.",
    uploadRequired: "Add an owned source image before cleanup.",
    workflowTitle: "Remove the temporary mark, preserve the real image",
    workflow: {
      upload: {
        title: "Upload a permitted source",
        body: "Use your own image, licensed asset, internal screenshot, or generated output.",
      },
      detect: {
        title: "Detect removable overlays",
        body: "Berryon targets internal review text, AI badges, proof marks, and temporary labels.",
      },
      review: {
        title: "Inspect reconstructed pixels",
        body: "Check UI text, chart lines, corners, product labels, shadows, and repeated texture.",
      },
    },
    faqTitle: "Responsible use",
    faq: {
      owned: {
        question: "Which marks can I remove?",
        answer:
          "Proof stamps, corner logos, timestamps, and tiled PREVIEW marks on images you own or have permission to edit.",
      },
      protected: {
        question: "Can I remove stock or creator watermarks?",
        answer:
          "No. Do not remove rights notices, stock-photo watermarks, creator signatures, or copyright markings from third-party images.",
      },
    },
  },
  clumsyScribble: {
    eyebrow: "Clumsy scribble tool",
    title: "Clumsy Scribble Generator",
    description:
      "Upload a photo and redraw it as a deliberately bad MS Paint-style doodle: shaky mouse lines, awkward resemblance, rough shapes, and just enough structure to make the result funny.",
    heroAlt: "A formal couple redrawn as a clumsy mouse-drawn doodle",
    heroCaption: "Keep the subject recognizable, then make the execution intentionally awkward.",
    workspaceTitle: "Generate the first scribble",
    workspaceDescription:
      "Upload one clear photo. Berryon applies the fixed clumsy scribble direction without exposing a prompt you need to tune.",
    runSettings: "GPT Image 2 · 1:1 · 1 output",
    uploadLabel: "Source image",
    uploadHint: "PNG, JPEG, or WebP up to 20 MB",
    automaticDescription:
      "The redraw uses shaky mouse lines, crude flat fills, awkward proportions, and an old paint-program finish while preserving a rough likeness.",
    generate: "Generate clumsy scribble",
    generating: "Drawing badly…",
    signInToGenerate: "Sign in to generate",
    signInNotice: "Sign in, then reselect the local source image.",
    queued: "Your clumsy scribble is queued.",
    running: "Redrawing the source with deliberately awkward lines.",
    failed: "Scribble generation failed. Review the source and try again.",
    resultReady: "Clumsy scribble ready",
    download: "Download image",
    continueInCanvas: "Continue in canvas",
    uploadUnsupported: "Use a PNG, JPEG, or WebP image.",
    uploadTooLarge: "The source image must be 20 MB or smaller.",
    uploadRequired: "Add a source image before generating.",
    beforeLabel: "SOURCE",
    afterLabel: "SCRIBBLE",
    comparisonLabel: "Compare the source image and clumsy scribble result",
    examplesTitle: "The best clumsy scribbles still have direction",
    examplesDescription:
      "The source stays legible, the marks feel primitive, and the result avoids polished illustration. Bad taste is the point, but control still matters.",
    examples: {
      couple: {
        title: "Mouse-drawn redraw",
        body: "The couple remains readable while the anatomy, hair, and clothing become awkwardly mouse-drawn.",
      },
      objects: {
        title: "Awkward product objects",
        body: "Wobbly perspective, uneven laces, crude fills, and misshapen edges keep the redraw obviously amateur.",
      },
      plant: {
        title: "Clumsy object redraw",
        body: "The plant remains recognizable while the pot, leaves, and desk lines are intentionally rough and off.",
      },
    },
    workflowTitle: "Make it bad on purpose",
    workflow: {
      upload: {
        title: "Upload a clear source",
        body: "Choose a photo where the subject has a readable silhouette.",
      },
      redraw: {
        title: "Apply the fixed scribble direction",
        body: "The prepared style asks for clumsy, mouse-drawn execution while retaining a rough likeness.",
      },
      review: {
        title: "Keep the joke recognizable",
        body: "Check that the subject still reads and the result feels intentionally bad rather than broken.",
      },
    },
    faqTitle: "About clumsy scribbles",
    faq: {
      definition: {
        question: "What is a clumsy scribble?",
        answer:
          "It is an intentionally awkward redraw: the subject stays recognizable, but the lines, fills, proportions, and mouse-drawn finish look amateur on purpose.",
      },
      trend: {
        question: "Is this the viral GPT Image MS Paint prompt?",
        answer:
          "It follows the same idea: upload a source image, request a clumsy MS Paint-style redraw, and keep the result funny rather than polished.",
      },
      subjects: {
        question: "Can I use portraits, pets, or product photos?",
        answer:
          "Yes. Clear portraits, pets, simple objects, and product photos work well when the silhouette is readable.",
      },
      filter: {
        question: "How is it different from a normal doodle filter?",
        answer:
          "A normal doodle filter often produces clean line art. This direction deliberately uses bad proportions, shaky outlines, flat fills, and awkward resemblance.",
      },
      rights: {
        question: "Which images can I upload?",
        answer:
          "Use an image you own or have permission to transform. Avoid third-party images whose rights are unclear.",
      },
    },
  },
  cutPaperCollage: {
    eyebrow: "Cut paper collage",
    title: "AI Cut Paper Collage Maker",
    description:
      "Upload one photo and reduce it to a few recognizable shapes, muted paper colors, dry-brush texture, and generous negative space.",
    heroAlt: "Portrait transformed into a sparse minimalist cut paper collage",
    heroCaption: "A few visual anchors carry the subject while most secondary detail disappears.",
    workspaceTitle: "Turn one photo into a sparse paper composition",
    workspaceDescription:
      "Use a source with one clear subject. Berryon identifies its defining anchors and rebuilds them with restrained paper and dry-brush shapes.",
    runSettings: "GPT Image 2 · 4:5 · 1 output",
    uploadLabel: "Source photo",
    uploadHint: "PNG, JPEG, or WebP up to 20 MB",
    automaticDescription:
      "The collage direction is fixed on purpose: roughly five to nine main paper shapes, a restrained source-derived palette, imperfect edges, subtle print grain, and generous warm negative space.",
    generate: "Make cut paper collage",
    generating: "Building collage…",
    signInToGenerate: "Sign in to generate",
    signInNotice: "Sign in, then reselect the local source photo.",
    queued: "Your collage is queued.",
    running: "Reducing the source to its defining shapes.",
    failed: "Collage generation failed. Review the source and try again.",
    resultReady: "Cut paper collage ready",
    download: "Download image",
    continueInCanvas: "Continue in canvas",
    uploadUnsupported: "Use a PNG, JPEG, or WebP image.",
    uploadTooLarge: "The source image must be 20 MB or smaller.",
    uploadRequired: "Add a source photo before generating.",
    workflowTitle: "Recognition comes from what survives the reduction",
    workflow: {
      upload: {
        title: "Choose one clear subject",
        body: "Portraits, pets, buildings, landscapes, and still lifes work when the silhouette reads quickly.",
      },
      reduce: {
        title: "Keep only defining anchors",
        body: "Berryon removes secondary scenery and rebuilds a few important shapes and color relationships.",
      },
      review: {
        title: "Check recognition at a glance",
        body: "The result should stay recognizable without restoring photographic fragments or clutter.",
      },
    },
    faqTitle: "Before you use the collage",
    faq: {
      process: {
        question: "How does the cut paper collage maker work?",
        answer:
          "It identifies a few defining anchors, removes secondary scenery, and rebuilds the subject with sparse paper and dry-brush shapes.",
      },
      photos: {
        question: "What photos work best?",
        answer:
          "Use a portrait, landscape, pet, building, or still life with one clear subject and an easy-to-read silhouette.",
      },
      difference: {
        question: "Is this a normal photo collage maker?",
        answer:
          "No. It transforms one photo into a minimalist deconstructed paper artwork rather than arranging several photos in a grid.",
      },
      detail: {
        question: "Will it preserve every detail?",
        answer:
          "No. The style deliberately removes most details and keeps only a few recognizable shapes, colors, and spatial relationships.",
      },
      rights: {
        question: "Can I use my own photo?",
        answer:
          "Yes. Upload an image you own or have permission to edit. Generation requires sign-in and Berryon credits.",
      },
    },
  },
  logoGenerator: {
    eyebrow: "AI logo generator",
    title: "AI Logo Generator",
    description:
      "Choose a practical logo type, write a focused brand brief, and generate one concept before vector cleanup and trademark review.",
    heroAlt: "Modular geometric logo mark and wordmark direction",
    heroCaption: "A focused concept pairs one memorable mark with a readable practical lockup.",
    workspaceTitle: "Start with a real brand brief",
    workspaceDescription:
      "Choose the type of mark you need, then describe the brand name, audience, tone, color direction, constraints, and where the logo will appear.",
    briefTitle: "What makes the brief useful",
    briefDescription:
      "Name the brand and category, identify the audience, describe the intended tone, list colors or symbols to explore or avoid, and say where the logo must work.",
    runSettings: "GPT Image 2 · 1:1 · 1 concept",
    presetLabel: "Logo type",
    promptLabel: "Brand brief",
    defaultPrompt: "",
    presets: {
      geometric: { label: "Minimal geometric" },
      lettermark: { label: "Lettermark" },
      wordmark: { label: "Wordmark" },
      appIcon: { label: "App icon" },
      badge: { label: "Badge emblem" },
    },
    generate: "Generate logo concept",
    generating: "Generating concept…",
    signInToGenerate: "Sign in to generate",
    signInNotice: "Your brief is saved. Sign in to continue.",
    queued: "Your logo concept is queued.",
    running: "Building the selected logo direction.",
    failed: "Logo generation failed. Review the brief and try again.",
    resultReady: "Logo concept ready",
    download: "Download image",
    continueInCanvas: "Continue in canvas",
    uploadUnsupported: "Use a supported image.",
    uploadTooLarge: "The image is too large.",
    uploadRequired: "No source image is required.",
    workflowTitle: "A useful first logo is a direction, not a finished identity",
    workflow: {
      brief: {
        title: "Write the constraints",
        body: "State the exact name, audience, tone, color direction, symbols to avoid, and required uses.",
      },
      direction: {
        title: "Choose one logo type",
        body: "Start with a geometric mark, lettermark, wordmark, app icon, or restrained badge.",
      },
      review: {
        title: "Test before adopting",
        body: "Check originality, small-size readability, monochrome use, vector construction, and trademark risk.",
      },
    },
    faqTitle: "Before you use the concept",
    faq: {
      generate: {
        question: "Can I generate a logo directly on this page?",
        answer:
          "Yes. Choose a logo type, enter a brand brief, sign in, and generate one concept before opening the full canvas.",
      },
      trademark: {
        question: "Is the generated logo final trademark artwork?",
        answer:
          "No. Treat it as concept art. Check originality, rebuild the final vector, and complete trademark review before publishing.",
      },
    },
  },
  notFound: {
    title: "Oops! The page you're looking for doesn't exist.",
    description: "It might have been moved or deleted.",
  },
} as const;
