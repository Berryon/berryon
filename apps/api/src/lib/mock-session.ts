/**
 * Mock Session for Development
 * Provides a fake session when DEV_MOCK_SESSION is enabled
 */

import { createHash, timingSafeEqual } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import type { Context } from "hono";
import { auth } from "../auth";
import { db } from "../db";
import { user } from "../db/schema";
import { env } from "../env";
import { identifyRequest } from "./request-context";
import { extractSessionCookieKey, getCachedSession, setCachedSession } from "./session-cache";

// Mock user data for development
const MOCK_USER_ID = "dev-user-00000000-0000-0000-0000-000000000000";
const MOCK_USER = {
  id: MOCK_USER_ID,
  name: "Dev User",
  email: "dev@localhost",
  emailVerified: true,
  image: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

// Mock session data
const MOCK_SESSION = {
  id: "dev-session-00000000-0000-0000-0000-000000000000",
  userId: MOCK_USER.id,
  expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30), // 30 days
  createdAt: new Date(),
  updatedAt: new Date(),
  token: "mock-token",
  ipAddress: "127.0.0.1",
  userAgent: "MockBrowser/1.0",
};

export type SessionData = {
  session: {
    id: string;
    userId: string;
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
    token: string;
    ipAddress: string | null;
    userAgent: string | null;
    impersonatedBy?: string | null;
  };
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified?: boolean;
    image?: string | null;
    createdAt?: Date;
    updatedAt?: Date;
  };
};

/**
 * Check if mock session is enabled
 * Works in development mode or self-host mode when DEV_MOCK_SESSION=true explicitly
 */
export function isMockSessionEnabled(): boolean {
  return (env.NODE_ENV === "development" || env.SELF_HOST_MODE) && env.DEV_MOCK_SESSION === true;
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function secureEqualHex(actual: string, expected: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(actual) || !/^[a-f0-9]{64}$/i.test(expected)) {
    return false;
  }

  return timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
}

function getBearerToken(headers: Headers): string | null {
  const authorization = headers.get("Authorization");
  if (!authorization) return null;

  const match = authorization.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

function getAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

async function getAutomationSession(headers: Headers): Promise<SessionData | null> {
  const expectedHash = process.env.ADMIN_AUTOMATION_TOKEN_SHA256?.trim();
  if (!expectedHash) return null;

  const token = getBearerToken(headers);
  if (!token) return null;

  if (!secureEqualHex(sha256Hex(token), expectedHash)) {
    return null;
  }

  const adminEmails = getAdminEmails();
  if (adminEmails.length === 0) return null;

  const matchingUsers = await db.query.user.findMany({
    where: inArray(user.email, adminEmails),
  });
  const byEmail = new Map(matchingUsers.map((row) => [row.email.toLowerCase(), row]));
  const automationUser = adminEmails.map((email) => byEmail.get(email)).find(Boolean);

  if (!automationUser) {
    return null;
  }

  const now = new Date();
  return {
    session: {
      id: `automation-session-${automationUser.id}`,
      userId: automationUser.id,
      expiresAt: new Date(now.getTime() + 1000 * 60 * 10),
      createdAt: now,
      updatedAt: now,
      token: "automation-token",
      ipAddress: null,
      userAgent: "BerryonAutomation/1.0",
    },
    user: automationUser,
  };
}

/**
 * Ensure mock user exists in database
 * Creates the mock user if it doesn't exist
 */
async function ensureMockUser(): Promise<void> {
  // Always check database to handle cases where DB was reset but process wasn't
  const existingUser = await db.query.user.findFirst({
    where: eq(user.id, MOCK_USER_ID),
  });

  if (!existingUser) {
    try {
      await db.insert(user).values({
        id: MOCK_USER_ID,
        name: MOCK_USER.name,
        email: MOCK_USER.email,
        emailVerified: true,
        balanceMicroUsd: 100_000_000, // $100 so local runs are not blocked by the paywall
      });
      console.log("🔧 Created mock user for development");
    } catch (error) {
      // Handle race condition where another request created the user
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (!errorMessage.includes("duplicate key")) {
        throw error;
      }
    }
  }
}

// Per-request memoization avoids duplicate Better Auth DB/cookie lookups when
// middleware (e.g. requireGenerationClearance, requireAdmin) and handlers both
// call getSessionOrMock(c) on the same Hono Context.
const requestSessionCache = new WeakMap<Context, Promise<SessionData | null>>();

/**
 * Get session with mock fallback for development
 * In development with DEV_MOCK_SESSION=true, returns mock session when real session is null
 */
export async function getSessionOrMock(c: Context): Promise<SessionData | null> {
  let pending = requestSessionCache.get(c);
  if (!pending) {
    pending = resolveSessionOrMock(c).then((result) => {
      // Another tab can replace the cookie before the original tab hears about it.
      // A caller may pin its expected account, never select the authenticated user.
      const expectedOwner = c.req.raw.headers.get("X-Expected-User-Id");
      if (expectedOwner !== null && expectedOwner !== result?.user.id) return null;
      if (result) identifyRequest(result.user.id, result.session.id);
      return result;
    });
    requestSessionCache.set(c, pending);
  }
  return pending;
}

async function resolveSessionOrMock(c: Context): Promise<SessionData | null> {
  const cookieKey = extractSessionCookieKey(c.req.raw.headers);
  if (cookieKey) {
    const cached = getCachedSession<SessionData>(cookieKey);
    if (cached) return cached;
  }

  // Try to get real session first
  const session = await auth.api.getSession({ headers: c.req.raw.headers });

  if (session) {
    const typed = session as SessionData;
    if (cookieKey) setCachedSession(cookieKey, typed.user.id, typed);
    return typed;
  }

  const automationSession = await getAutomationSession(c.req.raw.headers);
  if (automationSession) {
    return automationSession;
  }

  // Return mock session only in development mode
  if (isMockSessionEnabled()) {
    // Ensure mock user exists in database
    await ensureMockUser();

    return {
      session: MOCK_SESSION,
      user: MOCK_USER,
    };
  }

  return null;
}

/**
 * Get mock user ID for development
 */
export function getMockUserId(): string {
  return MOCK_USER_ID;
}
