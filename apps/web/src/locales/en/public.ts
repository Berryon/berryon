export const publicMessages = {
  header: {
    pricing: "Pricing",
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
    copyright: "© {{year}} Berryon. All rights reserved.",
  },
  landing: {
    cta: "Get Started",
    taglinePrefix: "Make it ",
    rotatingTexts: [
      "real 🎯",
      "stunning ✨",
      "deliverable 📦",
      "client-approved 😌",
      "revision-free 🙏",
      "portfolio-ready 🎉",
      "post-worthy 📱",
      "invoice-ready 💰",
      "precise 🎯",
      "professional 💼",
      "yours 🫵",
      "kinda amazing 🔥",
      "lovely ♥️",
    ],
    subtitle:
      "An infinite canvas with every major AIGC model\nGenerate, compare, refine — from idea to final output",
  },
  hero: {
    title: "One canvas, every AI model.",
    titleAccent: "Create without limits",
    description:
      "An infinite canvas that connects every top AI model — generate images, videos, and visual assets from a single workspace. You direct, AI executes.",
    primaryCta: "Start Free — {{signupBonusCredits}} Credits Included",
    secondaryCta: "View Pricing",
    modelBadgeLabel: "Powered by",
    screenshotAlt: "Berryon AI canvas workspace",
    // Legacy keys — kept until hero.tsx is rewritten
    browserUrl: "berryon.art/canvas",
    screenshotPlaceholder: "AI design studio preview",
  },
  trustBar: {
    label: "Trusted by creators using",
    modelCount: "6+ AI models integrated",
  },
  howItWorks: {
    title: "How it works",
    description: "From idea to finished visual in three steps",
    steps: [
      {
        title: "Describe your vision",
        description:
          "Type a prompt, select a model, and set your parameters. The AI understands your creative intent.",
      },
      {
        title: "AI generates on canvas",
        description:
          "Watch results appear directly on your infinite canvas. Compare outputs from different models side by side.",
      },
      {
        title: "Refine and export",
        description:
          "Inpaint details, upscale resolution, rearrange layouts — then export production-ready assets.",
      },
    ],
  },
  features: {
    title: "The AI studio built for creators",
    description:
      "Generate, compare, and iterate — all on one canvas, without switching between tools.",
    items: [
      {
        iconName: "Stack",
        title: "Every top model in one place",
        description:
          "Flux, Kling, Veo, Imagen — no extra accounts. Switch between models and compare results on the same canvas.",
      },
      {
        iconName: "Robot",
        title: "AI Agent collaboration",
        description:
          "Describe your style and direction. The AI generates, arranges, and iterates on the canvas — you decide, it executes.",
      },
      {
        iconName: "FrameCorners",
        title: "Infinite canvas, nothing gets lost",
        description:
          "Keep generated assets, references, and version comparisons on one canvas. Drag, compare, and rearrange without leaving the workspace.",
      },
      {
        iconName: "Selection",
        title: "Precise inpainting",
        description:
          "Select any region of an image, describe the change you want, and AI updates only that area while keeping the rest intact.",
      },
      {
        iconName: "ArrowsOut",
        title: "High-res upscaling",
        description: "One-click 2x / 4x upscaling to print and delivery-ready resolution.",
      },
      {
        iconName: "ClockCounterClockwise",
        title: "Every version stays on canvas",
        description:
          "All your generation history lives on the canvas. Go back, compare, and regenerate anything at any time.",
      },
    ],
  },
  showcase: {
    title: "Featured creations",
    emptyState: "Curated works coming soon",
    followCta: "Follow us for updates",
  },
  gallery: {
    title: "See what designers are making",
    description: "Real work made by designers on Berryon canvases",
    comingSoon: "Gallery coming soon",
  },
  landingPricing: {
    title: "Simple, transparent pricing",
    description: "Buy credits only when you need them. No subscription required.",
    signupBonus: "Sign up and get {{signupBonusCredits}} free credits",
    mostPopular: "Most Popular",
    creditsLabel: "{{count}} credits",
    approximateUsage: "≈ {{count}} image generations",
  },
  cta: {
    title: "Ready to start creating?",
    description: "Access every top AI model and land your creative vision precisely on one canvas.",
    bonusLine: "{{signupBonusCredits}} free credits on signup",
    primaryCta: "Get Started Free",
    secondaryCta: "Sign In",
  },
  pricingPage: {
    eyebrow: "Plans & Credits",
    modeLabel: "Pay As You Go",
    title: "Pricing",
    description: "Pay as you go with credits. Buy only what you need.",
    badges: {
      mostPopular: "Most Popular",
      bonus: "+{{percent}}% bonus",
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
  imageTools: {
    eyebrow: "Free image tools",
    title: "Long Image Slicer and Format Converter",
    description:
      "Upload an image and process it locally in your browser. Slice tall images into multiple parts by width and height, or convert between PNG, JPG, and WebP.",
    uploadTitle: "Drop an image here, or click to upload",
    uploadDescription:
      "Supports common image formats such as PNG, JPG, and WebP. Files stay in your browser.",
    sourcePreviewAlt: "Source image preview",
    sourceInfo: "{{width}} × {{height}} · {{size}}",
    modes: {
      slice: "Long image slicing",
      convert: "Format conversion",
    },
    fields: {
      width: "Source width",
      height: "Part height",
      format: "Output format",
    },
    widthLockedHint: "Slicing always uses the full source width, so there is no horizontal gap.",
    heightPresets: "Generate by ratio",
    presetNames: {
      square: "Square",
      portrait: "Portrait",
      post: "Tall post",
      story: "Full-screen",
    },
    sliceHint:
      "Enter a height or choose a ratio to generate equal cut lines. You can still click or drag lines afterward.",
    freeCrop: {
      empty: "Upload a long image first, then add cut lines.",
      hint: "Click the long image to add horizontal cut lines. Drag a line to refine it. Every segment exports at full source width.",
      addMiddle: "Add middle",
      clear: "Clear lines",
      previewAlt: "Free crop preview",
      dragLine: "Drag cut line {{index}}",
      deleteLine: "Delete cut line {{index}}",
      segments: "{{count}} segments planned",
      segmentTitle: "Segment {{index}}",
    },
    convertHint:
      "Format conversion keeps the original dimensions and only changes the output type.",
    outputPlan: "Output will use {{format}} files with .{{extension}} extension.",
    outputTitle: "Output",
    outputCount: "{{count}} files generated",
    outputInfo: "{{width}} × {{height}} · {{size}}",
    outputPreviewAlt: "{{name}} preview",
    emptyTitle: "No output yet",
    emptyDescription:
      "Upload an image and run the tool. Slices or converted images will appear here.",
    actions: {
      run: "Process image",
      processing: "Processing...",
      reset: "Clear",
      download: "Download",
      downloadAll: "Download all",
      downloading: "Zipping...",
    },
    errors: {
      invalidFile: "Please upload an image file.",
      loadFailed: "Could not read this image. Try another file.",
      missingFile: "Upload an image first.",
      invalidDimensions: "Width and height must be numbers greater than 0.",
      processFailed: "Processing failed. Try smaller dimensions or another format.",
      noOutputs: "Generate output files first.",
      downloadFailed: "Could not create the zip. Download files one by one.",
    },
  },
  demoCanvas: {
    navHome: "Home",
    navDemo: "Demo",
    navPricing: "Pricing",
    login: "Login / Register",
    startCreating: "Start Creating",
    heroTitle: "Berryon",
    heroTagline: "AI-Powered Infinite Creative Canvas",
    heroDescription:
      "Turn your creative vision into reality on an infinite canvas with AI. Start with a description — generate images, videos, characters, and storyboards.",
    demoSectionTitle: "Try creating something",
    scrollDown: "Scroll down",
    continueExploring: "Continue exploring",
    closingMessage: "Ready to start your unlimited creative journey?",
    loginDialogTitle: "Start Creating",
    loginDialogDescription: "Sign up free — get ~10 AI generations",
    loginDialogGoogle: "Continue with Google",
    loginDialogOr: "or",
    loginDialogEmailPlaceholder: "Enter your email",
    loginDialogSendLink: "Send login link",
    loginDialogCheckEmail: "Check your inbox",
    loginDialogCheckEmailDescription: "We sent a login link to {{email}}",
    loginDialogUseAnotherEmail: "Use a different email",
    loginDialogSendFailed: "Failed to send login link",
    loginDialogLoggedInTitle: "Go to workspace",
    loginDialogLoggedInDescription: "Enter your canvas and start creating",
    loginDialogVerificationFailed: "Verification failed. Please try again.",
  },
  notFound: {
    title: "Oops! The page you're looking for doesn't exist.",
    description: "It might have been moved or deleted.",
  },
} as const;
