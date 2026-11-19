export const auth = {
  title: "Welcome",
  description: "Sign in or create your account to continue",
  email: "Email address",
  invalidEmail: "Enter a valid email address.",
  sendCode: "Send verification code",
  orContinueWith: "or continue with",
  continueWithGoogle: "Continue with Google",
  oauthCallbackSuccess: "Sign-in successful. Returning...",
  unsupportedEmailDomain:
    "Please use a supported public email provider such as Gmail, Outlook, iCloud, Yahoo, Proton Mail, QQ Mail, or 163 Mail.",
  agreement: "By continuing, you agree to our Terms of Service and Privacy Policy.",
  emailOtp: {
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
