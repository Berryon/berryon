import { en as homeTools } from "../../components/home-tools/locales/copy";
export const app = {
  homeTools,
  header: {
    balance: "Balance: {{amount}}",
    balanceHint: "Add balance",
    settings: "Settings",
    billing: "Billing",
    admin: "Admin",
    signOut: "Sign out",
  },
  sidebar: {
    home: "Home",
    create: "Create",
    tools: "Tools",
    design: "Design",
    video: "Video",
    groups: {
      workspaces: "Workspaces",
      library: "Library",
    },
    brandKits: "Brand Kits",
    explore: "Explore",
    examples: "Example projects",
    assets: "Assets",
    moodboards: "Moodboards",
    featureGuide: "Feature Guide",
    changelog: "What's new",
    collapse: "Collapse",
    expand: "Expand",
    navigation: "Navigation",
    betaLabel: "Beta",
    new: "New",
    newMenu: {
      designDescription: "Images, posters, full campaign kits",
      designDetail: "Design Agent · infinite canvas",
      videoDescription: "Multi-shot films, shorts and ads",
      videoDetail: "Node canvas",
    },
    mobileMenuTitle: "Berryon navigation",
    mobileMenuDescription: "Open your work, your balance, and account actions.",
    openCommerceCenter: "Open balance and billing",
    balance: "Balance",
    balanceUnknown: "Unavailable",
    addBalance: "Add balance",
    more: "More",
    settings: "Settings",
    feedback: "Feedback",
    community: "Discord",
  },
  releaseCampaign: {
    dismiss: "Dismiss announcement",
    bar: "Seedream 5.5",
    eyebrow: "Multi-round editing × Seedream 5.5",
    title: "Edit the same image, a hundred times.",
    description:
      "Seedream 5.5 keeps the parts you did not touch in place between rounds, sets dense small text more accurately, and renders skin and light more like a photograph.",
    steps: {
      rounds: {
        title: "Keep one working image",
        description:
          "Each pass feeds the previous result back in. Save a checkpoint every few rounds and proof every edit.",
      },
      text: {
        title: "Write the words, then proof them",
        description:
          "Dense Chinese and English copy works well. A label can still come out wrong, so check each one at 100% zoom.",
      },
      price: {
        title: "1K from $0.02",
        description:
          "1K costs $0.02 and 2K costs $0.035, with up to 10 reference images. Transparent output and layer splitting are not open yet.",
      },
    },
    carousel: {
      label: "Seedream 5.5 multi-round edit preview",
      previous: "Previous image",
      next: "Next image",
      goToSlide: "View image {{number}}",
    },
    entryGuide: {
      title: "Seedream 5.5 · Now available",
      imageAlt: "A dense small-type poster generated with Seedream 5.5",
    },
    beforeLabel: "① One source still",
    afterLabel: "② After three successive edits",
    modelLabel: "1K · $0.02 · up to 10 references",
    try: "Try Seedream 5.5 ↗",
    gotIt: "Got it",
  },
} as const;
