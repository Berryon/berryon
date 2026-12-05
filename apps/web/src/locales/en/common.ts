export const common = {
  languageSwitcher: {
    label: "Language",
    options: {
      en: "EN",
      "zh-CN": "中文",
    },
  },
  themeToggle: {
    label: "Theme",
    triggerLabel: "Theme: {{theme}}",
    systemHint: "{{theme}}",
    options: {
      light: "Light",
      dark: "Dark",
      system: "System",
    },
  },
  actions: {
    retry: "Try again",
    getStarted: "Get Started",
    signIn: "Sign In",
    goToApp: "Go to App",
    backToHome: "Back to Home",
    purchase: "Purchase",
    subscribe: "Subscribe",
    processing: "Processing...",
    currentPlan: "Current Plan",
    comingSoon: "Coming soon",
    close: "Close",
  },
  status: {
    loaderLabel: "Loading",
    loading: "Loading...",
    connecting: "Connecting...",
    sending: "Sending...",
    checkingAccess: "Checking access...",
  },
  errors: {
    generationVerificationFailed: "Verification failed. Please try again.",
    generationVerificationClock:
      "Check your device date and time, then refresh the page and try again.",
    generationNotAllowed:
      "This generation request does not meet our content rules. Adjust your description and try again.",
    unexpected: "An unexpected error occurred",
    checkoutFailed: "Checkout failed",
    userDataFailed: "Failed to fetch user data",
    operationFailed: "Operation failed, please try again",
  },
  errorBoundary: {
    title: "Something went wrong",
    reload: "Reload page",
  },
  updateAvailable: {
    title: "New version available",
    description: "You can keep working and reload whenever it's convenient.",
    reload: "Reload",
  },
  impersonation: {
    active: "Viewing {{email}} as an administrator",
    exit: "Exit impersonation",
    exiting: "Exiting...",
    stopFailed: "Failed to restore your administrator session. Please try again.",
  },
  feedback: {
    send: "Send Feedback",
    thanksTitle: "Thank you for your feedback!",
    thanksDescription: "We appreciate your input.",
    description:
      "Help us improve Berryon. Bug reports, feature requests, and general feedback are all welcome.",
    type: "Type",
    message: "Message",
    messagePlaceholder: "Describe your feedback in detail...",
    messageTooShort: "Message must be at least 10 characters",
    cancel: "Cancel",
    submitting: "Submitting...",
    submit: "Submit Feedback",
    submitFailed: "Failed to submit feedback",
    types: {
      bug: "Bug Report",
      feature: "Feature Request",
      general: "General Feedback",
    },
  },
  confirm: "Confirm",
  save: "Save",
  cancel: "Cancel",
  legal: {
    privacy: "Privacy",
    terms: "Terms",
  },
  recharge: {
    title: "Add permanent credits",
    titleFirstPurchase: "Buy credits for your first creation",
    subtitleFirstPurchase:
      "Your account starts with 100 starter credits. Add permanent credits with a one-time purchase; no subscription required.",
    titleInsufficient: "Insufficient Credits",
    eyebrow: "Credit top-up · USD",
    subtitle: "Add credits as needed. Credit packs increase balance only, not plan benefits.",
    subtitleInsufficient:
      "If you create regularly, a subscription is usually a better fit. Use a credit pack for a temporary top-up.",
    balanceLabel: "Balance",
    balanceUnit: "credits",
    currentBalance: "Current balance: {{count}} credits",
    recommendedTag: "Recommended",
    bonusLabel: "BONUS",
    bonusExtraLabel: "EXTRA",
    selectShort: "Select",
    selectNamed: "Choose {{name}}",
    buyNow: "Buy Now",
    faqTitle: "Frequently Asked",
    faqExpandHint: "Click to expand",
    rechargeSuccess: "Credits added successfully!",
    confirmationPending: "Payment confirmation is pending. Retry to check your payment.",
    retryConfirmation: "Check payment again",
    paymentSuccess: "Payment succeeded. Credits usually arrive within a few seconds.",
    creditScopeLabel: "For all image and video models",
    creditScopeText:
      "Purchased credits work with every image and video model on every plan. Models are already credit-based, so credits do not unlock a separate catalog.",
    securePaymentLabel: "Secure checkout",
    securePaymentText: "Stripe processes your payment details over an encrypted checkout session.",
    subscriptionTitle: "For regular creation, you can also subscribe",
    subscriptionPrompt:
      "If you create regularly, a subscription adds monthly credits, more storage, and higher concurrency. Every model uses credits either way, so these plan benefits are separate from one-time credit purchases.",
    subscriptionCta: "Subscribe",
    packagesTitle: "One-time credit packs",
    packagesDescription:
      "Buy permanent credits as needed with a one-time purchase to start creating. No subscription required.",
    packageHelpers: {
      starterTagline: "Small top-up",
      standardTagline: "Everyday top-up",
      powerTagline: "Large top-up",
      // {{lo}}-{{hi}} are the image count derived from (premium 16 cr/image, standard 8 cr/image)
      imageRange: "credits · ≈ {{hi}}–{{lo}} images (standard / premium)",
      unitPrice: "{{price}} per 100 credits",
    },
    faq: {
      paymentMethodsQ: "Which payment methods are supported?",
      paymentMethodsA:
        "Card payments are supported through Stripe. To use Alipay, switch Berryon to Chinese before checkout, then choose Alipay in Stripe Checkout when it is available for your region.",
      refundQ: "Can I get a refund?",
      refundA:
        "Purchased credits are non-refundable. Please confirm your tier before checkout — credits never expire.",
      expireQ: "Do credits expire?",
      expireA: "No. Credits stay in your account indefinitely until you spend them.",
      failureQ: "Do failed generations cost credits?",
      failureA:
        "No. If a generation fails due to server error, model issue or timeout, the deducted credits are automatically refunded.",
      deliveryQ: "How soon are credits available?",
      deliveryA:
        "Once Stripe confirms payment, credits usually arrive within a few seconds. If they are not visible yet, refresh your balance in the billing panel.",
      tierDiffQ: "What's different between tiers besides the credit amount?",
      tierDiffA:
        "Credit packs differ only in credit quantity and unit price. They do not change membership benefits.",
      membershipBenefitsQ: "Do credit packs include benefits beyond credits?",
      membershipBenefitsA:
        "No. Credit packs only add permanent credits. Subscriptions add higher storage and concurrency; every model is already available with credits.",
      imageCostQ: "How many credits does image generation cost?",
      imageCostA:
        "GPT Image 2 medium starts around 8 credits. Standard 1K images are around 12 credits, premium models start around 20 credits, and high-quality large images can reach 56 credits.",
      videoCostQ: "How many credits does video generation cost?",
      videoCostA:
        "Video cost scales with duration and model. Kling at 8s is around 120 credits; SeedDance at 8s is around 56 credits. High-end 1080p video can cost several hundred credits.",
      editCostQ: "How much do inpainting and HD Restore cost?",
      editCostA:
        "Inpainting costs about 12 credits per edit, HD Restore about 5 credits, background removal about 4 credits.",
    },
  },
  subscription: {
    welcome: {
      title: "Welcome to Berryon. Thanks for being here early.",
      subtitle:
        "We're still in Beta. All subscription plans are {{percent}}% off throughout the beta period. Pick a plan that fits and start creating.",
      badge: "Beta · Early Access −{{percent}}%",
      terms:
        "USD. Renews automatically at your selected billing interval; cancel anytime. Review the full amount at checkout.",
      explore: "I'll explore first",
      compare: "Compare all plans",
    },
    eyebrow: "Plans · USD",
    title: "Plans for image and video work",
    subtitle:
      "Every image and video model is paid with credits on any plan. Paid plans add monthly credits, more storage, and higher concurrency.",
    perMonth: "/mo",
    monthlyCredits: "{{count}} monthly credits",
    gptImages: "≈ {{count}} standard images",
    planPill: "{{count}} credits",
    creditDiscount: "{{percent}}% off",
    planCta: "Subscribe",
    starterCta: "Subscribe Starter",
    proCta: "Subscribe Pro · {{capacity}}",
    checkoutLoading: "Opening checkout...",
    checkoutFailed: "Failed to open subscription checkout",
    topUpCta: "Buy credits",
    disabledCheckoutCta: "Subscription checkout",
    footerNote:
      "Credit packs only add permanent credits; they do not add storage or concurrency benefits.",
    billing: {
      monthly: "Monthly",
      annual: "Annual",
      annualBadge: "Save up to 29%",
      annualSavings: "Annual saves {{savings}}/year",
      annualActiveSavings: "Save {{percent}}% · {{savings}}/year off",
      earlyBirdPrice: "Beta early-bird · {{percent}}% off",
      earlyBirdAnnualSavings: "Annual saves {{savings}}/yr",
      annualBilling: "Billed yearly at {{price}}",
      discount: "Save {{percent}}%",
    },
    badges: {
      popular: "Most popular",
      bestValue: "Best value",
      lowCommitment: "Low commitment",
      custom: "Custom",
    },
    publicPlans: {
      starter: {
        eyebrow: "Starter",
        name: "Starter",
        tagline: "A lower-commitment way to start creating every month.",
      },
      pro: {
        eyebrow: "Pro",
        name: "Pro",
        tagline: "Choose the monthly capacity that fits your production rhythm.",
      },
    },
    capacity: {
      eyebrow: "Monthly capacity",
      selected: "{{count}} credits per month",
      ariaLabel: "Choose Pro monthly credit capacity",
      ariaValue: "{{count}} credits per month",
    },
    sections: {
      plans: {
        eyebrow: "Plans",
        title: "Subscription plans",
        subtitle: "Same model catalog, different monthly volume.",
      },
      planMatrix: {
        eyebrow: "Plan comparison",
        title: "How Free, Starter, and Pro differ",
        subtitle:
          "All plans use the same credit-based model catalog. Compare price, storage, concurrency, and approximate output here.",
      },
      member: {
        eyebrow: "Included",
      },
      compare: {
        eyebrow: "Free vs paid",
      },
    },
    metric: {
      startingPrice: "Starts at",
      includedCredits: "Credits included",
      includedCreditsValue: "{{count}} credits / month",
    },
    free: {
      price: "Free",
      planPill: "Basic",
      creditsValue: "No monthly credits",
      outputValue: "100 starter credits on signup",
      cta: "Continue with your credits",
    },
    planLabels: {
      free: "Free",
      starter: "Member",
      creator: "Member",
      pro: "Member",
      studio: "Member",
    },
    plans: {
      free: {
        name: "Free",
        tagline: "Basic trial access.",
      },
      starter: {
        name: "Starter",
        tagline: "Full access, lighter allowance.",
      },
      creator: {
        name: "Pro · 6K",
        tagline: "Pro access with 6,000 monthly credits.",
      },
      pro: {
        name: "Pro · 10K",
        tagline: "Pro access with 10,000 monthly credits.",
      },
      studio: {
        name: "Pro · 24K",
        tagline: "Pro access with 24,000 monthly credits.",
      },
    },
    planStats: {
      credits: "Monthly credits",
      gptImage2: "GPT Image 2",
      activeTasks: "Concurrent tasks",
      storage: "Workspace storage",
    },
    planFeatures: {
      freeModels: "All models, paid with credits",
      freeTopUp: "Can still buy top-up credits",
      freeQueue: "Standard queue",
      monthlyCredits: "Monthly credits",
      gptImage2: "Create regular GPT Image 2 batches",
      nanoBanana2: "Use Nano Banana 2 for lighter image work",
      creditBasedModels: "All models, paid with credits",
      activeTasks: "Active generation limit: {{count}}",
      seedance2: "Generate short videos with Seedance 2.0",
      topUp: "Top-ups available",
      memberQueue: "Member queue access",
      priority: "Member queue access",
      batchWorkflow: "More room for boards, batches, and project iteration",
      topUpBoost: "Member top-up bonuses planned for later",
    },
    valueStrip: {
      sameAccess: "Same model catalog",
      monthlyRefresh: "Credits refresh monthly",
      topUp: "Top-ups still work",
    },
    planFeatureChips: {
      freeModels: "Basic models",
      freeTopUp: "Top-up",
      freeQueue: "Standard queue",
      monthlyCredits: "Monthly grant",
      gptImage2: "GPT Image 2",
      nanoBanana2: "Nano Banana 2",
      creditBasedModels: "All models",
      seedance2: "Seedance 2.0",
      topUp: "Top-up",
      memberQueue: "Member queue",
      priority: "Member queue",
      batchWorkflow: "Batch workflow",
      topUpBoost: "Top-up boost",
    },
    planMatrix: {
      headers: {
        feature: "Feature",
      },
      rows: {
        monthlyPrice: "Price",
        unitPrice: "Per 100 credits",
        monthlyCredits: "Credits",
        workspaceStorage: "Storage",
        activeTasks: "Concurrent tasks",
        standardImageOutput: "GPT Image 2",
        nanoBanana2: "Nano Banana 2",
        nanoBananaPro: "Nano Banana Pro · 1K",
        seedance2: "Seedance 2.0",
        modelAccess: "Model access",
        bestFor: "Best for",
      },
      creditValue: "{{count}} credits",
      freeMonthlyCredits: "No monthly credits",
      freeOutputValue: "Granted credits",
      withCreditsValue: "With credits",
      notApplicableValue: "—",
      imageValue: "{{count}} images",
      videoValue: "{{count}}s video",
      activeTasksValue: "{{count}} tasks",
      modelAccessValues: {
        free: "All models with credits",
        starter: "All models with credits",
        pro: "All models with credits",
        studio: "All models with credits",
      },
    },
    enterprise: {
      eyebrow: "Enterprise",
      title: "Enterprise",
      subtitle: "Custom credits, onboarding, and support for teams.",
      letsTalk: "Let's talk",
      customTerms: "Custom billing and terms",
      cta: "Contact us",
      items: {
        customCredits: {
          label: "Custom credit allocation",
          body: "Set monthly credits around campaign volume instead of a fixed public tier.",
        },
        training: {
          label: "Team training",
          body: "Help creators standardize prompts, references, and production handoff.",
        },
        support: {
          label: "Priority support",
          body: "A clearer support path for teams running repeatable production work.",
        },
        api: {
          label: "API planning",
          body: "Discuss workflow API and private model routing needs before rollout.",
        },
      },
    },
    member: {
      title: "Included with every paid plan",
      subtitle:
        "Starter and every Pro capacity share the same credit-based model catalog. Pro adds better credit value and lets you choose more storage and production room.",
      items: {
        monthlyGrant: {
          label: "Monthly credits",
          body: "Credits are added each billing cycle so you can plan recurring work.",
        },
        priority: {
          label: "Member queue",
          body: "Starter and every Pro capacity use the paid member queue.",
        },
        launchAccess: {
          label: "All image and video models",
          body: "Every image and video model is available with credits on any plan; paid plans add monthly credits, storage, and concurrency.",
        },
        topUp: {
          label: "Top-ups still work",
          body: "Need more credits that month? Add a top-up without changing your plan.",
        },
      },
    },
    faq: {
      eyebrow: "FAQ",
      title: "Before you choose",
      subtitle: "The practical details that affect usage, budget, and day-to-day production.",
      items: {
        monthlyCredits: {
          question: "What happens to monthly credits?",
          answer:
            "Subscription credits refresh each billing period. Unused subscription credits are replaced by the new allowance, while top-up credits stay separate until spent.",
        },
        modelAccess: {
          question: "Do I need a subscription to use premium models?",
          answer:
            "No. Every image and video model is available on every plan and is paid with credits. Paid plans add monthly credits, more storage, and higher concurrency; they do not unlock a separate model catalog.",
        },
        activeTasks: {
          question: "What does the active task limit mean?",
          answer:
            "Queued and running generations both count as active tasks. Free and Starter allow {{free}} and {{starter}} tasks. Pro 6K, Pro 10K, and Pro 24K allow {{creator}}, {{pro}}, and {{studio}} tasks respectively.",
        },
        topUps: {
          question: "What if I run out of credits?",
          answer:
            "You can add a top-up without changing plans. Top-up credits stay available alongside the subscription allowance until they are spent.",
        },
        storage: {
          question: "What counts toward workspace storage?",
          answer:
            "Workspace storage covers uploaded references and generated assets kept in your account. Deleting unused assets frees storage for new work.",
        },
        planChanges: {
          question: "Can I cancel later?",
          answer:
            "Yes. You can cancel renewal from Billing and keep paid access through the current period. Self-serve capacity changes are not available yet.",
        },
      },
    },
    compare: {
      title: "Free vs paid access",
      subtitle:
        "Every plan uses the same credit-based model catalog. Paid plans add monthly credits, storage, and concurrency.",
      headers: {
        topic: "What changes",
        member: "Paid member",
        payg: "Free or top-up only",
      },
      rows: {
        credits: {
          topic: "Monthly credits",
          member: "Credits included every billing cycle.",
          payg: "No monthly plan credits.",
        },
        modelAccess: {
          topic: "Model access",
          member: "Every model is available with credits.",
          payg: "Same credit-based catalog.",
        },
        costModel: {
          topic: "Extra usage",
          member: "Can add top-up credits if monthly allowance runs out.",
          payg: "Uses purchased or granted credits only.",
        },
        queue: {
          topic: "Queue",
          member: "Member queue access.",
          payg: "Standard queue.",
        },
        topUp: {
          topic: "Top-up credits",
          member: "Top-up credits remain available until spent.",
          payg: "Top-up credits remain available until spent.",
        },
      },
    },
  },
} as const;
