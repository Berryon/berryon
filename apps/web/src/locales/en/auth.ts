import { marketingAuthCopy } from "../../../marketing/data/locales/components.auth";

const copy = marketingAuthCopy.en;

export const auth = {
  title: "Sign in to Berryon",
  description: copy.body,
  email: "Email address",
  invalidEmail: "Enter a valid email address.",
  sendCode: "Send verification code",
  discordEmailUnverified: copy.discordEmailUnverified,
  accountNotLinked: copy.accountNotLinked,
  story: {
    label: "Selected work",
    pause: "Pause showcase",
    resume: "Resume showcase",
    mono: { title: "MONO", caption: "One prototype. One canvas." },
    sill: { title: "SILL", caption: "One logo, carried from a business card to a studio door." },
    garment: { title: "Cut & color", caption: "Trade cotton for rust-colored wool. Keep the cut." },
    tram: {
      title: "Last Tram",
      caption: "A streetcar after the rain. A short film made in Berryon Flow.",
    },
    flower: {
      title: "Paper garden",
      caption: "A gerbera, a glass vase and a shadow cut from paper.",
    },
  },
  emailPlaceholder: copy.emailPlaceholder,
  separator: copy.separator,
  continueWithDiscord: copy.continueWithDiscord,
  continueWithGoogle: copy.continueWithGoogle,
  oauthCallbackSuccess: "Sign-in successful. Returning...",
  oauthCallbackFailed: "Sign-in did not complete. Returning...",
  unsupportedEmailDomain:
    "Please use a supported public email provider such as Gmail, Outlook, iCloud, Yahoo, Proton Mail, QQ Mail, or 163 Mail.",
  agreement:
    "By continuing, you agree to our <terms>Terms of Service</terms> and <privacy>Privacy Policy</privacy>.",
  emailOtp: {
    verificationUnavailable: "Email verification is unavailable. Please try again later.",
    securityCheckFailed: "Email verification failed. Please try sending the code again.",
    checkEmail: "Check your email",
    sentTo: "We sent a verification code to {{email}}",
    codePlaceholder: "Enter 6-digit code",
    invalidCode: "That verification code is incorrect. Check the code and try again.",
    requestNewCode: "Request a new verification code and try again.",
    verifyCode: "Verify code",
    resendCode: "Resend code",
    expiresIn: "The code expires in 10 minutes.",
    useDifferentEmail: "Use a different email",
  },
} as const;
