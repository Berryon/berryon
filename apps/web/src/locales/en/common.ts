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
    title: "Get More Credits",
    titleInsufficient: "Insufficient Credits",
    subtitle: "Choose a credit pack to continue creating.",
    subtitleInsufficient: "You don't have enough credits for this operation. Top up to continue.",
    currentBalance: "Current balance: {{count}} credits",
    buyNow: "Buy Now",
    faqTitle: "Frequently Asked Questions",
    rechargeSuccess: "Credits added successfully!",
    faq: {
      expireQ: "Do credits expire?",
      expireA: "No. Credits never expire and remain in your account until used.",
      paymentQ: "What payment methods are accepted?",
      paymentA: "We accept all major credit and debit cards via Stripe.",
      deliveryQ: "How soon are credits available?",
      deliveryA: "Credits are added to your account instantly after payment.",
      refundQ: "Can I get a refund?",
      refundA: "We do not offer refunds for purchased credits. Please choose your pack carefully.",
      imageCostQ: "How many credits does image generation cost?",
      imageCostA:
        "Standard 1K images cost around 8 credits. Premium models start at 16 credits. Larger sizes (2K, 4K) scale up proportionally, peaking around 30 credits per image.",
      videoCostQ: "How many credits does video generation cost?",
      videoCostA:
        "Video cost scales with duration and model. Kling at 8s is around 90 credits; SeedDance at 8s is around 42 credits. Across 3–15s the range is 22–168 credits.",
      editCostQ: "How much do inpainting and upscaling cost?",
      editCostA:
        "Inpainting costs about 8 credits per edit, upscaling about 5 credits, background removal about 2 credits.",
      modelPriceQ: "Why do different models have different prices?",
      modelPriceA:
        "Each AI model has different computational costs. Premium models produce higher-quality results but require more resources, which is reflected in the credit cost.",
    },
  },
} as const;
