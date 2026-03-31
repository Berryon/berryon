import { SIGNUP_BONUS_CREDITS } from "@repo/shared";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink } from "better-auth/plugins/magic-link";
import { db } from "./db";
import { addCredits } from "./lib/credits-service";
import { consumeInviteCode } from "./lib/invite-code-service";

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
 * Send email via Zeabur Email API
 */
async function sendEmail(to: string, subject: string, html: string) {
  const apiKey = process.env.ZEABUR_EMAIL_API_KEY;
  const from = process.env.EMAIL_FROM || "noreply@berryon.art";

  if (!apiKey) {
    console.error("❌ ZEABUR_EMAIL_API_KEY is not configured, cannot send magic link email");
    throw new Error("Email service not configured");
  }

  const response = await fetch("https://api.zeabur.com/api/v1/zsend/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });

  if (!response.ok) {
    const body = await response.text();
    console.error(`❌ Failed to send email to ${to}: ${response.status} ${body}`);
    throw new Error(`Email send failed: ${response.status}`);
  }
}

/**
 * Better Auth instance
 * Handles authentication and session management
 * Note: Environment variables are validated in index.ts via validateEnv()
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
  plugins: [
    magicLink({
      expiresIn: 600, // 10 minutes
      sendMagicLink: async ({ email, url }) => {
        await sendEmail(email, "Sign in to Berryon", buildMagicLinkEmail(url));
      },
    }),
  ],
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          try {
            await addCredits(user.id, SIGNUP_BONUS_CREDITS, "signup_bonus");
            console.log(`✅ Signup bonus: ${SIGNUP_BONUS_CREDITS} credits granted to ${user.id}`);
          } catch (error) {
            console.error(`Failed to grant signup bonus to ${user.id}:`, error);
          }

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
