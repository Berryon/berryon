export const publicMessages = {
  header: {
    pricing: "Pricing",
    openMenu: "Open menu",
  },
  footer: {
    description:
      "Access every top AI model. Generate, compare, and refine your creative work on one infinite canvas.",
    product: "Product",
    legal: "Legal",
    copyright: "© {{year}} Berryon. All rights reserved.",
  },
  hero: {
    title: "Direct your creative vision with AI,",
    titleAccent: "not luck",
    description:
      "One infinite canvas, every top AI model. Describe what you want, watch AI execute it — adjust at any step, stay in control throughout.",
    primaryCta: "Get Started",
    secondaryCta: "View Pricing",
    browserUrl: "berryon.art/canvas",
    screenshotPlaceholder: "AI design studio preview",
  },
  features: {
    title: "The AI studio built for designers",
    description:
      "Generate, compare, and iterate — all on one canvas, without switching between tools.",
    items: [
      {
        icon: "✦",
        title: "Every top model in one place",
        description:
          "Midjourney, Flux, Kling, Veo — no extra accounts. Switch between models and compare results on the same canvas.",
      },
      {
        icon: "✦",
        title: "Infinite canvas, nothing gets lost",
        description:
          "Keep generated assets, references, and version comparisons on one canvas. Drag, compare, and rearrange without leaving the workspace.",
      },
      {
        icon: "✦",
        title: "AI Agent collaboration",
        description:
          "Describe your style and direction. The AI generates, arranges, and iterates on the canvas — you decide, it executes.",
      },
      {
        icon: "✦",
        title: "Precise inpainting",
        description:
          "Select any region of an image, describe the change you want, and AI updates only that area while keeping the rest intact.",
      },
      {
        icon: "✦",
        title: "High-res upscaling",
        description: "One-click 2x / 4x upscaling to print and delivery-ready resolution.",
      },
      {
        icon: "✦",
        title: "Every version stays on canvas",
        description:
          "All your generation history lives on the canvas. Go back, compare, and regenerate anything at any time.",
      },
    ],
  },
  gallery: {
    title: "See what designers are making",
    description: "Real work made by designers on Berryon canvases",
    comingSoon: "Gallery coming soon",
  },
  landingPricing: {
    title: "Simple, transparent pricing",
    description: "Buy credits only when you need them. No subscription required.",
    mostPopular: "Most Popular",
    creditsLabel: "{{count}} credits",
  },
  cta: {
    title: "Ready to start creating?",
    description:
      "Access every top AI model and land your creative vision precisely on one canvas.",
    primaryCta: "Get Started",
    secondaryCta: "Sign In",
  },
  pricingPage: {
    eyebrow: "Plans & Credits",
    modeLabel: "Pay As You Go",
    title: "Pricing",
    description: "Pay as you go with credits. Buy only what you need.",
    badges: {
      mostPopular: "Most Popular",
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
  notFound: {
    title: "Oops! The page you're looking for doesn't exist.",
    description: "It might have been moved or deleted.",
  },
} as const;
