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
    carousel: "carousel",
    slideType: "slide",
    slide: "{{title}}, {{position}} of {{total}}",
    pause: "Pause showcase",
    resume: "Resume showcase",
    prompt: "Prompt",
    compare: "Compare before and after",
    share: "{{before}}% before, {{after}}% after",
    mono: {
      title: "MONO",
      caption: "A silver headphone prototype becomes a studio portrait.",
      prompt: "Put these headphones on a model in profile and keep the red dot visible.",
    },
    sill: {
      title: "SILL",
      caption: "One logo, carried from a business card to a studio door.",
      prompt: "Apply this wordmark to a business card and the studio’s front door.",
    },
    cover: {
      title: "AVRELINE",
      caption: "A fashion portrait with a masthead and two cover lines.",
      prompt: "Make this an AVRELINE cover with two quiet headlines and a soft print finish.",
    },
    product: {
      title: "SALT & STONE",
      caption: "A studio packshot alongside the outdoor campaign photo.",
      prompt:
        "Shoot low against clear blue sky, pressing this bottle to a sunlit, lathered shoulder as she looks back.",
    },
    removal: {
      title: "Ceramic still life",
      caption: "A glazed vase on pale travertine.",
      prompt: "Remove the blue cup and its shadow, then fill in the stone underneath.",
    },
    tram: {
      title: "Last Tram",
      caption: "A streetcar after the rain.",
      prompt: "Follow the last tram through rain-soaked streets after dark.",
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
