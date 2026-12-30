export const aiNeeds = {
  source: "To start creating, use Berryon Cloud or add your own API keys.",
  cloudBalance: "Your Berryon balance is too low for this. Top up, then try again.",
  cloudSignIn: "Sign in to your Berryon account, then try again.",
  cloudUnreachable:
    "Berryon Cloud can't be reached. Check your internet connection, then try again.",
  cloudUpload:
    "Your files could not be uploaded because the connection is too slow or unstable. You were not charged. Try again, or use smaller files.",
  cloudFeature: "Berryon Cloud doesn't support this yet. You can use your own API keys for it.",
} as const;

export const priceChanged = "The price changed. Check it, then try again.";

export const aiNeedTitles = {
  sourceTitle: "Choose how to use AI",
  cloudBalanceTitle: "Not enough balance",
  cloudSignInTitle: "Sign in to use Berryon Cloud",
  cloudUnreachableTitle: "Connection problem",
  cloudUploadTitle: "Upload failed",
  cloudFeatureTitle: "Not in Berryon Cloud yet",
} as const;

export const aiSteps = {
  useCloud: "Use Berryon Cloud",
  addKeys: "Add API keys",
  topUp: "Top up",
  signIn: "Sign in",
  openSettings: "Open settings",
  cloudOn: "Berryon Cloud is on. You can start again now.",
  failed: "That didn't work. Please try again.",
} as const;

export const desktopAccount = {
  loadFailed: {
    title: "Your account could not be checked",
    body: "Your work is safe on this computer.",
    action: "Try again",
  },
  signIn: {
    title: "Sign in to Berryon",
    body: "New here? Signing in creates your account.",
    local: "Your work stays on this computer.",
    action: "Sign in with your browser",
    methods: "Google, Discord or email code",
  },
  waiting: {
    title: "Continue in your browser",
    body: "Berryon opens as soon as you have signed in.",
    again: "Open the browser again",
    cancel: "Cancel",
  },
  verify: {
    title: "Connect to the internet to continue",
    body: "Berryon checks your account online once every 30 days.",
    action: "Check again",
    other: "Sign in again",
  },
  outdated: {
    action: "Download the latest version",
    retry: "Try again",
  },
  errors: {
    timeout: "Signing in took too long. Please try again.",
    denied: "Sign-in was cancelled in the browser.",
    network: "Berryon can't be reached. Check your internet connection.",
    client_outdated: "This version of Berryon is too old to sign in.",
    failed: "That didn't work. Please try again.",
  },
  choose: {
    title: "How do you want to use AI?",
    body: "You can change this in Settings at any time.",
    cloud: {
      title: "Berryon Cloud",
      points: {
        setup: "Works right away, no setup",
        models: "Images, video and Agent included",
        price: "Pay for what you use, from the same balance as the web app",
      },
      action: "Use Cloud",
    },
    keys: {
      title: "My API keys",
      points: {
        price: "You pay the model provider directly",
        models: "Your keys decide which models you can use",
        storage: "Keys are stored encrypted on this computer",
      },
      action: "Add my keys",
    },
    skip: "Skip for now",
    signedInAs: "Signed in as {{email}}",
  },
} as const;
