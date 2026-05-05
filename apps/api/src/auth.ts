import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { captcha } from "better-auth/plugins";
import { magicLink } from "better-auth/plugins/magic-link";
import { Resend } from "resend";
import { db } from "./db";
import { consumeInviteCode } from "./lib/invite-code-service";
import { grantSignupBonusForNewUser } from "./lib/signup-bonus-service";

const AUTH_CAPTCHA_ENDPOINTS = ["/sign-in/magic-link", "/sign-in/social"];

/**
 * Pending invite code claims — maps email → invite code.
 * Set before auth signup, consumed in databaseHooks.user.create.after.
 * Entries are cleaned up after consumption or after 10 minutes.
 */
export const pendingInviteClaims = new Map<string, { code: string; timestamp: number }>();

/** Register an invite code claim for an email (called from invite-codes route) */
export function claimInviteCode(email: string, code: string): void {
  pendingInviteClaims.set(email.toLowerCase(), { code, timestamp: Date.now() });
  // Clean up stale claims older than 10 minutes
  const tenMinutesAgo = Date.now() - 10 * 60 * 1000;
  for (const [key, val] of pendingInviteClaims) {
    if (val.timestamp < tenMinutesAgo) {
      pendingInviteClaims.delete(key);
    }
  }
}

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
 * Build magic link email HTML with inline styles
 */
function buildMagicLinkEmail(url: string): string {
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
          <p style="margin:0;font-size:14px;color:#A1A1AA;line-height:1.5;">Click the button below to sign in. This link expires in 10 minutes.</p>
        </td></tr>
        <tr><td align="center" style="padding-bottom:32px;">
          <a href="${url}" style="display:inline-block;padding:12px 32px;background:#FAFAFA;color:#09090B;font-size:14px;font-weight:600;text-decoration:none;border-radius:8px;">Sign in</a>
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
    console.error("❌ RESEND_API_KEY is not configured, cannot send magic link email");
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

  return [
    ...(turnstileSecretKey
      ? [
          captcha({
            provider: "cloudflare-turnstile",
            secretKey: turnstileSecretKey,
            endpoints: AUTH_CAPTCHA_ENDPOINTS,
          }),
        ]
      : []),
    magicLink({
      expiresIn: 600, // 10 minutes
      sendMagicLink: async ({ email, url }) => {
        await sendEmail(email, "Sign in to Berryon", buildMagicLinkEmail(url));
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
  secret: process.env.BETTER_AUTH_SECRET!,
  baseURL: process.env.BETTER_AUTH_URL!,
  trustedOrigins:
    process.env.NODE_ENV === "production"
      ? process.env.FRONTEND_URL
        ? [process.env.FRONTEND_URL]
        : []
      : [
          // Portless domains (*.localhost) — covers all worktree subdomains
          "https://*.localhost",
          "http://*.localhost",
          // Traditional localhost with any port
          ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : []),
        ],
  plugins: buildAuthPlugins(),
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await grantSignupBonusForNewUser(user.id, user.email);

          // Consume pending invite code claim
          const claim = pendingInviteClaims.get(user.email.toLowerCase());
          if (claim) {
            try {
              await consumeInviteCode(claim.code);
              pendingInviteClaims.delete(user.email.toLowerCase());
              console.log(`✅ Invite code consumed for ${user.id}: ${claim.code}`);
            } catch (error) {
              console.error(`Failed to consume invite code for ${user.id}:`, error);
            }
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
