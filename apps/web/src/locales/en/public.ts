export const publicMessages = {
  header: {
    pricing: "Upgrade plan",
    membershipComingSoon: "Plans coming soon",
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
    modeLabel: "Pay As You Go",
    title: "Pricing",
    description: "Pay as you go with credits. Buy only what you need.",
    subscriptionCta: "Coming soon",
    subscriptionSecondaryCta: "Plan monthly usage",
    creditsLabel: "{{count}} credits",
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
  notFound: {
    title: "Oops! The page you're looking for doesn't exist.",
    description: "It might have been moved or deleted.",
  },
} as const;
