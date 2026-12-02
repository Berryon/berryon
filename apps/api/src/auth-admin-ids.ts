import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "./db";
import { user } from "./db/schema";
import { appLogger } from "./lib/logger";

export const authAdminUserIds: string[] = [];

export function getAdminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminEmail(email: string): boolean {
  return getAdminEmails().has(email.toLowerCase());
}

export function isVerifiedAdmin(actor: { email: string; emailVerified?: boolean }): boolean {
  return actor.emailVerified === true && isAdminEmail(actor.email);
}

export function isAuthAdminUserId(userId: string): boolean {
  return authAdminUserIds.includes(userId);
}

export async function initializeAuthAdminUserIds(): Promise<string[]> {
  const configuredEmails = [...getAdminEmails()];

  if (configuredEmails.length === 0) {
    authAdminUserIds.splice(0);
    return authAdminUserIds;
  }

  const rows = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(
      and(
        eq(user.emailVerified, true),
        inArray(sql<string>`lower(${user.email})`, configuredEmails),
      ),
    );

  authAdminUserIds.splice(0, authAdminUserIds.length, ...rows.map((row) => row.id));

  const matchedEmails = new Set(rows.map((row) => row.email.toLowerCase()));
  const missingCount = configuredEmails.filter((email) => !matchedEmails.has(email)).length;
  if (missingCount > 0) {
    appLogger.warn({ missingCount }, "configured auth admins not found");
  }

  return authAdminUserIds;
}
