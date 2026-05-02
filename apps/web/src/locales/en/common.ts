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
    getStarted: "Get Started",
    signIn: "Sign In",
    goToApp: "Go to App",
    backToHome: "Back to Home",
    purchase: "Purchase",
    subscribe: "Subscribe",
    processing: "Processing...",
    currentPlan: "Current Plan",
    close: "Close",
  },
  status: {
    loading: "Loading...",
    connecting: "Connecting...",
    sending: "Sending...",
    checkingAccess: "Checking access...",
  },
  errors: {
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
    description: "A new Berryon version is available. Reload the page to update.",
    reload: "Reload",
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
    title: "Top up your canvas",
    titleInsufficient: "Insufficient Credits",
    eyebrow: "Top up · GBP",
    subtitle:
      "Credits never expire and are charged only when you generate. Secure checkout via Stripe.",
    subtitleInsufficient: "You don't have enough credits for this operation. Top up to continue.",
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
    paymentSuccess: "Payment succeeded. Credits usually arrive within a few seconds.",
    trustModelsLabel: "Model families included",
    trustModelsText: "Use one credit balance across supported image and video model families.",
    securePaymentLabel: "Secure checkout",
    securePaymentText: "Stripe processes your payment details over an encrypted checkout session.",
    packageHelpers: {
      starterTagline: "First taste",
      standardTagline: "Daily work · Featured",
      powerTagline: "Heavy lifting",
      // {{lo}}-{{hi}} are the image count derived from (premium 16 cr/image, standard 8 cr/image)
      imageRange: "credits · ≈ {{hi}}–{{lo}} images (standard / premium)",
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
        "Nothing else. All tiers share the same features and models. Standard / Power simply give you more credits at a lower per-credit rate.",
      imageCostQ: "How many credits does image generation cost?",
      imageCostA:
        "Standard 1K images cost around 8 credits. Premium models start at 16 credits. Larger sizes (2K, 4K) scale up proportionally, peaking around 30 credits per image.",
      videoCostQ: "How many credits does video generation cost?",
      videoCostA:
        "Video cost scales with duration and model. Kling at 8s is around 90 credits; SeedDance at 8s is around 42 credits. Across 3–15s the range is 22–168 credits.",
      editCostQ: "How much do inpainting and upscaling cost?",
      editCostA:
        "Inpainting costs about 8 credits per edit, upscaling about 5 credits, background removal about 2 credits.",
    },
  },
} as const;
