import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, captcha, oneTap } from "better-auth/plugins";
import { emailOTP } from "better-auth/plugins/email-otp";
import { Resend } from "resend";
import { authAdminUserIds } from "./auth-admin-ids";
import { db } from "./db";
import { env } from "./env";
import {
  REFERRAL_ATTRIBUTION_COOKIE,
  getClearReferralAttributionCookieOptions,
  readReferralAttributionCookie,
} from "./lib/referral-attribution";
import { applyReferral } from "./lib/referral-service";
import { grantSignupBonusForNewUser } from "./lib/signup-bonus-service";

const AUTH_CAPTCHA_ENDPOINTS = ["/email-otp/send-verification-otp", "/sign-in/social"];

/**
 * Build social providers config based on available environment variables
 * Only adds providers that have both clientId and clientSecret configured
 */
function buildSocialProviders() {
  const providers: Record<string, { clientId: string; clientSecret: string }> = {};

  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    providers.google = {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    };
  }

  return providers;
}

/**
 * Build email OTP HTML with inline styles
 */
function buildEmailOtpEmail(otp: string): string {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:#09090B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#09090B;padding:48px 24px;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#18181B;border-radius:12px;border:1px solid #27272A;padding:40px;">
        <tr><td align="center" style="padding-bottom:24px;">
          <span style="font-size:11px;font-weight:600;letter-spacing:0.2em;text-transform:uppercase;color:#A1A1AA;">Berryon</span>
        </td></tr>
        <tr><td align="center" style="padding-bottom:8px;">
          <h1 style="margin:0;font-size:20px;font-weight:600;color:#FAFAFA;">Sign in to Berryon</h1>
        </td></tr>
        <tr><td align="center" style="padding-bottom:32px;">
          <p style="margin:0;font-size:14px;color:#A1A1AA;line-height:1.5;">Enter this verification code in Berryon. It expires in 10 minutes.</p>
        </td></tr>
        <tr><td align="center" style="padding-bottom:32px;">
          <div style="display:inline-block;padding:14px 24px;background:#FAFAFA;color:#09090B;font-size:28px;font-weight:700;letter-spacing:0.22em;border-radius:8px;">${otp}</div>
        </td></tr>
        <tr><td align="center">
          <p style="margin:0;font-size:12px;color:#52525B;line-height:1.5;">If you didn't request this email, you can safely ignore it.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`.trim();
}

/**
 * Send email via Resend API
 */
async function sendEmail(to: string, subject: string, html: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "noreply@berryon.art";

  if (!apiKey) {
    console.error("❌ RESEND_API_KEY is not configured, cannot send auth email");
    throw new Error("Email service not configured");
  }

  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({ from, to, subject, html });

  if (error) {
    console.error(`❌ Failed to send email to ${to}:`, error);
    throw new Error(`Email send failed: ${error.message}`);
  }
}

function getTurnstileSecretKey(): string | undefined {
  const secretKey = process.env.TURNSTILE_SECRET_KEY;
  if (secretKey) return secretKey;

  if (process.env.NODE_ENV === "production") {
    throw new Error("TURNSTILE_SECRET_KEY is required in production");
  }

  return undefined;
}

function buildAuthPlugins() {
  const turnstileSecretKey = getTurnstileSecretKey();
  const googleClientId = process.env.GOOGLE_CLIENT_ID;

  return [
    admin({
      adminUserIds: authAdminUserIds,
      impersonationSessionDuration: 30 * 60,
    }),
    ...(googleClientId ? [oneTap({ clientId: googleClientId })] : []),
    ...(turnstileSecretKey
      ? [
          captcha({
            provider: "cloudflare-turnstile",
            secretKey: turnstileSecretKey,
            endpoints: AUTH_CAPTCHA_ENDPOINTS,
          }),
        ]
      : []),
    emailOTP({
      allowedAttempts: 3,
      expiresIn: 600, // 10 minutes
      otpLength: 6,
      storeOTP: "hashed",
      sendVerificationOTP: async ({ email, otp }) => {
        await sendEmail(email, "Your Berryon verification code", buildEmailOtpEmail(otp));
      },
    }),
  ];
}

/**
 * Better Auth instance
 * Handles authentication and session management
 * Note: Environment variables are validated via the env singleton in env.ts
 */
export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
  }),
  socialProviders: buildSocialProviders(),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins:
    env.NODE_ENV === "production"
      ? [env.FRONTEND_URL, env.MARKETING_URL]
      : [
          // Portless domains (*.localhost) — covers all worktree subdomains
          "https://*.localhost",
          "http://*.localhost",
          // Traditional localhost with any port
          env.FRONTEND_URL,
          env.MARKETING_URL,
        ],
  plugins: buildAuthPlugins(),
  databaseHooks: {
    user: {
      create: {
        after: async (user, context) => {
          await grantSignupBonusForNewUser(user.id, user.email);

          const referralCode = readReferralAttributionCookie(context?.headers);
          if (!referralCode) return;

          try {
            await applyReferral(user.id, referralCode);
            context?.setCookie(
              REFERRAL_ATTRIBUTION_COOKIE,
              "",
              getClearReferralAttributionCookieOptions(),
            );
          } catch (error) {
            console.error(`Failed to apply referral attribution for ${user.id}:`, error);
          }
        },
      },
    },
  },
});

/**
 * Session type inferred from Better Auth
 */
export type Session = typeof auth.$Infer.Session;
