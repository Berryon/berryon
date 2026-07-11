export const publicMessages = {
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
    copyright: "© {{year}} HaruTech, LLC. All rights reserved.",
  },
  pricingPage: {
    eyebrow: "Plans & Credits",
    modeLabel: "Purchase mode",
    title: "Choose how to buy",
    description:
      "Use subscriptions for steady monthly work, or buy credit packs for one-time balance top-ups. Both can be used together.",
    tabs: {
      subscription: "Subscription plans",
      credits: "Buy credits",
    },
    subscriptionSection: {
      title: "Subscription plans",
      description: "Monthly credits plus premium model, concurrency, and storage benefits.",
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
  notFound: {
    title: "Oops! The page you're looking for doesn't exist.",
    description: "It might have been moved or deleted.",
  },
} as const;
