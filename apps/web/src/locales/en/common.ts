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
  legal: {
    privacy: "Privacy",
    terms: "Terms",
  },
} as const;
