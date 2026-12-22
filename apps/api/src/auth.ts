import { getApiOrigin } from "@repo/shared";
import { APIError, type BetterAuthOptions, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
import { admin, oneTap } from "better-auth/plugins";
import { emailOTP } from "better-auth/plugins/email-otp";
import { z } from "zod";
import { authAdminUserIds } from "./auth-admin-ids";
import { db } from "./db";
import { env } from "./env";
import { getAllowedOrigins } from "./lib/allowed-origins";
import { REGISTRATION_EMAIL_DOMAIN_ERROR } from "./lib/email-risk";
import { isLocalWorkspaceLoginEnabled, localWorkspaceLogin } from "./lib/local-workspace-login";
import { getClientIp } from "./lib/rate-limit";
import {
  getRegistrationEmailBlockReasonForSignup,
  isNewRegistrationEmailBlocked,
} from "./lib/registration-email-policy";
import {
  extractSessionCookieKey,
  invalidateSessionCacheForUser,
  invalidateSessionCookieKey,
  invalidateSessionTokenCache,
} from "./lib/session-cache";
import {
  getSignupAttributionForCreation,
  googleFirstTouchCookie,
  resolveOAuthCallbackProvider,
} from "./lib/signup-attribution";
import { sendEmail } from "./lib/transactional-email";
import { verifyTurnstileToken } from "./lib/turnstile-service";

// Public email-OTP endpoints that can create and deliver a code in Better Auth.
const otpSendPaths = new Set([
  "/email-otp/send-verification-otp",
  "/email-otp/request-password-reset",
  "/forget-password/email-otp",
  "/email-otp/request-email-change",
]);

async function verifyOtpSend(headers?: Headers) {
  if (env.SELF_HOST_MODE) return;
  if (env.NODE_ENV === "development" && !env.TURNSTILE_SECRET_KEY) return;
  const token = headers?.get("CF-Turnstile-Response")?.trim();
  if (!token)
    throw new APIError("BAD_REQUEST", {
      code: "TURNSTILE_REQUIRED",
      message: "Security verification is required.",
    });
  const result = await verifyTurnstileToken({
    token,
    expectedAction: "email_otp_send",
    forceEnabled: true,
    remoteIp: headers ? getClientIp(headers) : undefined,
  });
  if (
    !result.enabled ||
    result.reason === "not_configured" ||
    result.errorCodes?.some((code) =>
      ["internal-error", "missing-input-secret", "invalid-input-secret"].includes(code),
    )
  ) {
    throw new APIError("SERVICE_UNAVAILABLE", {
      code: "TURNSTILE_UNAVAILABLE",
      message: "Security verification is unavailable.",
    });
  }
  if (!result.success)
    throw new APIError("BAD_REQUEST", {
      code: "TURNSTILE_INVALID",
      message: "Security verification failed. Please retry.",
    });
}

/**
 * Build social providers config based on available environment variables
 * Only adds providers that have both clientId and clientSecret configured
 */
function buildSocialProviders() {
  const providers: NonNullable<BetterAuthOptions["socialProviders"]> = {};

  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    providers.google = {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    };
  }

  if (env.DISCORD_CLIENT_ID && env.DISCORD_CLIENT_SECRET) {
    providers.discord = {
      clientId: env.DISCORD_CLIENT_ID,
      clientSecret: env.DISCORD_CLIENT_SECRET,
      // The native Discord provider requests identify and email and maps profile.verified.
      prompt: "consent",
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
    localWorkspaceLogin(isLocalWorkspaceLoginEnabled()),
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
  advanced: {
    ipAddress: {
      ipAddressHeaders: ["cf-connecting-ip", "x-real-ip", "x-forwarded-for"],
    },
  },
  user: {
    additionalFields: {
      signupAttribution: { type: "json", required: false, input: false, returned: false },
    },
  },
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
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (!otpSendPaths.has(ctx.path)) return;
      await verifyOtpSend(ctx.headers);
      if (
        ctx.path === "/email-otp/send-verification-otp" &&
        ctx.body?.type === "sign-in" &&
        typeof ctx.body.email === "string" &&
        z.email().safeParse(ctx.body.email.toLowerCase()).success &&
        (await isNewRegistrationEmailBlocked(ctx.body.email))
      ) {
        throw new APIError("FORBIDDEN", {
          code: "EMAIL_DOMAIN_NOT_ALLOWED",
          message: REGISTRATION_EMAIL_DOMAIN_ERROR,
        });
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (
        ctx.path === "/sign-out" ||
        ctx.path.startsWith("/revoke-session") ||
        ctx.path.startsWith("/admin/ban-user") ||
        ctx.path.startsWith("/admin/revoke-user-session") ||
        ctx.path.startsWith("/admin/impersonate-user") ||
        ctx.path.startsWith("/admin/stop-impersonating")
      ) {
        const bodyUserId =
          ctx.body && typeof ctx.body === "object" && "userId" in ctx.body
            ? (ctx.body as { userId?: unknown }).userId
            : undefined;
        const contextUserId = (
          ctx.context as { session?: { user?: { id?: unknown } } | null } | undefined
        )?.session?.user?.id;
        if (typeof bodyUserId === "string" && bodyUserId) {
          invalidateSessionCacheForUser(bodyUserId);
        } else if (ctx.path === "/sign-out") {
          const cookieKey = ctx.headers ? extractSessionCookieKey(ctx.headers) : null;
          if (cookieKey) {
            invalidateSessionCookieKey(cookieKey);
          } else if (typeof contextUserId === "string" && contextUserId) {
            invalidateSessionCacheForUser(contextUserId);
          } else {
            invalidateSessionTokenCache();
          }
        } else if (typeof contextUserId === "string" && contextUserId) {
          invalidateSessionCacheForUser(contextUserId);
        } else {
          invalidateSessionTokenCache();
        }
      }
      if (ctx.path !== "/sign-in/social") return;
      const cookie = await googleFirstTouchCookie(ctx.headers, env.BETTER_AUTH_SECRET);
      if (cookie) ctx.setHeader("set-cookie", cookie);
    }),
  },
  databaseHooks: {
    user: {
      create: {
        before: async (newUser, context = null) => {
          if (resolveOAuthCallbackProvider(context) === "discord" && !newUser.emailVerified) {
            throw new APIError("FORBIDDEN", {
              code: "DISCORD_EMAIL_UNVERIFIED",
              message: "Please verify your email address in Discord before signing up.",
            });
          }
          if (await getRegistrationEmailBlockReasonForSignup(newUser.email)) {
            throw new APIError("FORBIDDEN", {
              code: "EMAIL_DOMAIN_NOT_ALLOWED",
              message: REGISTRATION_EMAIL_DOMAIN_ERROR,
            });
          }
          const signupAttribution = await getSignupAttributionForCreation(
            context,
            env.BETTER_AUTH_SECRET,
          );
          if (signupAttribution) return { data: { ...newUser, signupAttribution } };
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
