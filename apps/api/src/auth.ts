import { getApiOrigin } from "@repo/shared";
import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, oneTap } from "better-auth/plugins";
import { emailOTP } from "better-auth/plugins/email-otp";
import { Resend } from "resend";
import { authAdminUserIds } from "./auth-admin-ids";
import { db } from "./db";
import { env } from "./env";
import { getAllowedOrigins } from "./lib/allowed-origins";
import { getRegistrationEmailBlockReason, REGISTRATION_EMAIL_DOMAIN_ERROR } from "./lib/email-risk";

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
  const apiKey = env.RESEND_API_KEY;
  const from = env.EMAIL_FROM;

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

function buildAuthPlugins() {
  const googleClientId = process.env.GOOGLE_CLIENT_ID;

  return [
    admin({
      adminUserIds: authAdminUserIds,
      impersonationSessionDuration: 30 * 60,
    }),
    ...(googleClientId ? [oneTap({ clientId: googleClientId })] : []),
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
  baseURL:
    env.NODE_ENV === "production" && env.ALLOWED_ORIGINS
      ? {
          allowedHosts: env.ALLOWED_ORIGINS.map((origin) => new URL(getApiOrigin(origin)).host),
          protocol: "https",
        }
      : env.BETTER_AUTH_URL,
  session: { expiresIn: 60 * 60 * 24 * 7 },
  trustedOrigins:
    env.NODE_ENV === "production"
      ? getAllowedOrigins(env)
      : [
          // Portless domains (*.localhost) — covers all worktree subdomains
          "https://*.localhost",
          "http://*.localhost",
          // Traditional localhost with any port
          ...getAllowedOrigins(env),
        ],
  databaseHooks: {
    user: {
      create: {
        before: async (newUser) => {
          if (getRegistrationEmailBlockReason(newUser.email)) {
            throw new APIError("FORBIDDEN", { message: REGISTRATION_EMAIL_DOMAIN_ERROR });
          }
        },
      },
    },
  },
  plugins: buildAuthPlugins(),
});

/**
 * Session type inferred from Better Auth
 */
export type Session = typeof auth.$Infer.Session;
