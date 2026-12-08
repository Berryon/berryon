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
  billing: {
    estimatedCost: "Est. {{cost}}",
  },
  recharge: {
    title: "Add balance",
    titleFirstPurchase: "Add balance for your first creation",
    subtitleFirstPurchase:
      "Your account starts with $1.00. Add balance whenever you need more. There is no subscription.",
    titleInsufficient: "Not enough balance",
    eyebrow: "Top-up · USD",
    subtitle:
      "Pick an amount. Your balance never expires and each run is charged its supplier list price.",
    subtitleInsufficient: "This run costs more than your balance. Add balance to continue.",
    balanceLabel: "Balance",
    amountTitle: "Top-up amount",
    amountDescription: "Minimum {{min}}. Your balance grows by exactly this amount.",
    presetsLabel: "Suggested amounts",
    customAmountLabel: "Custom amount in US dollars",
    amountInvalid: "Enter an amount between {{min}} and {{max}}, in whole cents.",
    breakdown: {
      balance: "Added to your balance",
      platformFee: "Platform fee (5.5%)",
      fixedFee: "Payment processing",
      total: "Total charged",
    },
    payCta: "Pay {{total}}",
    payCtaDisabled: "Enter an amount",
    redirecting: "Opening checkout…",
    faqTitle: "Frequently Asked",
    faqExpandHint: "Click to expand",
    confirmationPending: "Payment confirmation is pending. Retry to check your payment.",
    retryConfirmation: "Check payment again",
    paymentSuccess: "Payment succeeded. Your balance usually updates within a few seconds.",
    scopeLabel: "For all image and video models",
    scopeText:
      "Your balance works with every image and video model. Each run is charged the supplier's public list price, shown before you generate.",
    securePaymentLabel: "Secure checkout",
    securePaymentText: "Stripe processes your payment details over an encrypted checkout session.",
    faq: {
      paymentMethodsQ: "Which payment methods are supported?",
      paymentMethodsA:
        "Card payments are supported through Stripe. To use Alipay, switch Berryon to Chinese before checkout, then choose Alipay in Stripe Checkout when it is available for your region.",
      refundQ: "Can I get a refund?",
      refundA: "Top-ups are non-refundable. Your balance never expires.",
      expireQ: "Does my balance expire?",
      expireA: "No. Your balance stays in your account until you spend it.",
      failureQ: "Do failed generations cost anything?",
      failureA:
        "No. If a generation fails due to a server error, model issue or timeout, the amount reserved for it is refunded automatically.",
      deliveryQ: "How soon is my balance updated?",
      deliveryA:
        "Once Stripe confirms payment, your balance usually updates within a few seconds. If it has not, refresh your balance in the billing panel.",
      pricingQ: "How much does a generation cost?",
      pricingA:
        "Each run is charged the supplier's public list price with no markup. For example, a Nano Banana 2 1K image is $0.015 and a 5-second 720p Seedance 2.0 video is $0.71. The price is shown before you generate.",
    },
  },
} as const;
