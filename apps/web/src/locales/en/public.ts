export const publicMessages = {
  header: {
    pricing: "Pricing",
    openMenu: "Open menu",
  },
  footer: {
    description:
      "Build storyboards, scripts, and visual ideas faster with an AI-first creative workspace.",
    product: "Product",
    legal: "Legal",
    copyright: "© {{year}} Berryon. All rights reserved.",
  },
  hero: {
    title: "Turn your ideas into storyboards",
    titleAccent: "in record time",
    description:
      "An AI-native workspace for scripts, shots, and visual generation so your next concept moves from rough thought to production-ready plan faster.",
    primaryCta: "Get Started",
    secondaryCta: "View Pricing",
    browserUrl: "berryon.ai/canvas",
    screenshotPlaceholder: "Creative workspace preview",
  },
  features: {
    title: "Everything you need to create faster",
    description:
      "From scripting to visual planning, Berryon gives you a single place to explore, refine, and package creative work.",
    items: [
      {
        icon: "⚡",
        title: "Fast Iteration",
        description:
          "Draft ideas, shots, and directions quickly without losing momentum between tools.",
      },
      {
        icon: "🧠",
        title: "AI-Native Workflow",
        description:
          "Generate scripts, assets, and creative variations directly inside the workspace.",
      },
      {
        icon: "🗂️",
        title: "Project-Centered",
        description:
          "Keep storyboard tables, scripts, and visual references connected to the same project.",
      },
      {
        icon: "🎬",
        title: "Built for Visual Teams",
        description:
          "Support early concept work for films, ads, short videos, and other visual storytelling.",
      },
      {
        icon: "📊",
        title: "Type-Safe Platform",
        description:
          "A modern TypeScript stack keeps product logic consistent across frontend and backend.",
      },
      {
        icon: "🚀",
        title: "Ready to Scale",
        description:
          "Authentication, billing, and project infrastructure are already wired for growth.",
      },
    ],
  },
  landingPricing: {
    title: "Simple, transparent pricing",
    description: "Buy credits only when you need them. No subscription required.",
    mostPopular: "Most Popular",
    creditsLabel: "{{count}} credits",
  },
  cta: {
    title: "Ready to build faster?",
    description:
      "Start shaping scripts, storyboards, and production ideas in one AI-powered workspace.",
    primaryCta: "Start Building",
    secondaryCta: "Sign In",
  },
  pricingPage: {
    title: "Pricing",
    description: "Pay as you go with credits. Buy only what you need.",
    tabs: {
      subscriptions: "Subscriptions",
      credits: "Credit Packs",
    },
    intervals: {
      monthly: "Monthly",
      yearly: "Yearly",
      save: "Save 17%",
      perMonth: "/mo",
    },
    badges: {
      recommended: "Recommended",
      mostPopular: "Most Popular",
    },
    creditPackExtras: {
      neverExpires: "Never expires",
      securePayment: "Secure payment",
    },
    planNames: {
      free: "Free",
      pro: "Pro",
      max: "Max",
    },
    planDescriptions: {
      free: "Get started with basic features",
      pro: "For creative professionals",
      max: "Unlimited creative power",
    },
    planFeatures: {
      free: ["5 projects", "1K resolution", "Purchase credits as needed", "Standard queue"],
      pro: [
        "50 projects",
        "2K resolution",
        "500 monthly credits included",
        "Video generation",
        "3 concurrent tasks",
      ],
      max: [
        "Unlimited projects",
        "4K resolution",
        "2,000 monthly credits included",
        "Video generation",
        "5 concurrent tasks",
        "Priority queue",
      ],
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
