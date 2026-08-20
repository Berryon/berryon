import { inArray, sql } from "drizzle-orm";
import { db } from "./db";
import { user } from "./db/schema";
import { appLogger } from "./lib/logger";
import { getAdminEmails } from "./middleware/admin";

export const authAdminUserIds: string[] = [];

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
    .where(inArray(sql<string>`lower(${user.email})`, configuredEmails));

  authAdminUserIds.splice(0, authAdminUserIds.length, ...rows.map((row) => row.id));

  const matchedEmails = new Set(rows.map((row) => row.email.toLowerCase()));
  const missingCount = configuredEmails.filter((email) => !matchedEmails.has(email)).length;
  if (missingCount > 0) {
    appLogger.warn({ missingCount }, "configured auth admins not found");
  }

  return authAdminUserIds;
}
