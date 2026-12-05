import { eq, sql } from "drizzle-orm";
import { db } from "../db";
import { user } from "../db/schema";
import { getRegistrationEmailBlockReason } from "./email-risk";
import { hasPendingReviewInvitation } from "./project-review-invitations";

export async function getRegistrationEmailBlockReasonForSignup(email: string) {
  const reason = getRegistrationEmailBlockReason(email);
  if (reason !== "untrusted_email_domain") return reason;

  return (await hasPendingReviewInvitation(email)) ? null : reason;
}

export async function isNewRegistrationEmailBlocked(email: string) {
  if (!(await getRegistrationEmailBlockReasonForSignup(email))) return false;
  const existing = await db.query.user.findFirst({
    columns: { id: true },
    where: eq(sql<string>`lower(${user.email})`, email.trim().toLowerCase()),
  });
  return !existing;
}
