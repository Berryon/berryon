import { SIGNUP_BONUS_CREDITS } from "@repo/shared";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "./db";
import { addCredits } from "./lib/credits-service";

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

  if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
    providers.github = {
      clientId: process.env.GITHUB_CLIENT_ID,
      clientSecret: process.env.GITHUB_CLIENT_SECRET,
    };
  }

  return providers;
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
  trustedOrigins: process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : [],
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
        },
      },
    },
  },
});

/**
 * Session type inferred from Better Auth
 */
export type Session = typeof auth.$Infer.Session;
