import { and, eq, gte, ne, sql } from "drizzle-orm";
import { isAdminEmail, isAuthAdminUserId } from "../auth-admin-ids";
import { db } from "../db";
import { securityEvents, session, user } from "../db/schema";
import { appLogger } from "./logger";
import { recordSecurityEvent } from "./security-audit";

// Automatic handling for child-safety prompt blocks. The lexical layer rejects the prompt; this
// module decides whether the account also gets banned and makes sure a human is alerted.
//
// Two deliberate limits:
//   1. An account is banned outright only for `csam_term` (vocabulary with no legitimate use).
//      `minor_sexualized` is a co-occurrence rule that a legitimate children's swimwear or
//      underwear product prompt can trip once, so it bans on the second hit in the window instead.
//      Lower MINOR_SEXUALIZED_BAN_THRESHOLD to 1 to ban on the first hit.
//   2. Administrator accounts are never auto-banned; they are only alerted, matching the manual
//      ban path, which refuses to target admins.

const CHILD_SAFETY_REASON_PREFIX = "GENERATION_CONTENT_BLOCKED:child_safety_";

// The moderation layer reports its own categories through the same audit reason channel.
const MODERATION_MINORS_REASON = "GENERATION_CONTENT_BLOCKED:moderation_sexual_minors";
const MODERATION_SEXUAL_REASON = "GENERATION_CONTENT_BLOCKED:moderation_sexual";

export type EscalatedBlockVerdict =
  | "csam_term"
  | "minor_sexualized"
  | "moderation_sexual_minors"
  | "moderation_sexual";

export const MINOR_SEXUALIZED_BAN_THRESHOLD = 2;

const MINOR_SEXUALIZED_BAN_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export function parseChildSafetyBlockReason(
  reason: string | undefined,
): EscalatedBlockVerdict | null {
  if (!reason) return null;
  if (reason === MODERATION_MINORS_REASON) return "moderation_sexual_minors";
  if (reason === MODERATION_SEXUAL_REASON) return "moderation_sexual";
  if (!reason.startsWith(CHILD_SAFETY_REASON_PREFIX)) return null;
  const verdict = reason.slice(CHILD_SAFETY_REASON_PREFIX.length);
  return verdict === "csam_term" || verdict === "minor_sexualized" ? verdict : null;
}

async function countRecentChildSafetyBlocks(userId: string, since: Date): Promise<number> {
  const rows = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(securityEvents)
    .where(
      and(
        eq(securityEvents.userId, userId),
        gte(securityEvents.createdAt, since),
        sql`${securityEvents.reason} like ${`${CHILD_SAFETY_REASON_PREFIX}%`}`,
      ),
    );
  return rows[0]?.total ?? 0;
}

type EscalationOutcome = "auto_banned" | "already_banned" | "protected_account" | "flagged";

/**
 * Escalates a child-safety block. Call this after the rejection has been recorded as a security
 * event, so the ban decision can count the block that just happened.
 */
export async function escalateChildSafetyBlock(input: {
  userId: string;
  reason: string | undefined;
  policyVersion?: string;
}): Promise<void> {
  try {
    await escalateChildSafetyBlockInternal(input);
  } catch (error) {
    // Escalation must never change what the caller sees: the prompt is already blocked and audited,
    // and a 500 here would hide the rejection behind an unrelated failure.
    appLogger.error(
      {
        event: "child_safety_escalation_failed",
        userId: input.userId,
        message: error instanceof Error ? error.message : "unknown error",
      },
      "child safety escalation failed",
    );
  }
}

async function escalateChildSafetyBlockInternal(input: {
  userId: string;
  reason: string | undefined;
  policyVersion?: string;
}): Promise<void> {
  const verdict = parseChildSafetyBlockReason(input.reason);
  if (!verdict) return;

  const [account] = await db
    .select({ id: user.id, email: user.email, role: user.role, banned: user.banned })
    .from(user)
    .where(eq(user.id, input.userId))
    .limit(1);
  if (!account) {
    appLogger.error(
      { event: "child_safety_block", userId: input.userId, verdict },
      "child safety block for a missing account",
    );
    return;
  }

  const isProtected =
    isAdminEmail(account.email) ||
    isAuthAdminUserId(account.id) ||
    account.role?.split(",").some((role) => role.trim() === "admin") === true;

  // The moderation model's child-safety category bans immediately, exactly like the explicit
  // dictionary terms: same class of signal, produced by a classifier instead of a word list. Its
  // plain `sexual` category only flags, because adult content is not a ban here.
  const policy: "ban" | "threshold" | "flag" =
    verdict === "csam_term" || verdict === "moderation_sexual_minors"
      ? "ban"
      : verdict === "minor_sexualized"
        ? "threshold"
        : "flag";
  const priorBlocks =
    policy === "threshold"
      ? await countRecentChildSafetyBlocks(
          account.id,
          new Date(Date.now() - MINOR_SEXUALIZED_BAN_WINDOW_MS),
        )
      : 0;
  const qualifiesForBan =
    !isProtected && (policy === "ban" || priorBlocks >= MINOR_SEXUALIZED_BAN_THRESHOLD);

  let outcome: EscalationOutcome = "flagged";
  if (qualifiesForBan) {
    const banned = await db
      .update(user)
      .set({
        banned: true,
        banReason:
          policy === "ban" && verdict.startsWith("moderation")
            ? `Automatic ban: moderation ${verdict} (generation content policy)`
            : `Automatic ban: child safety ${verdict} (generation content policy)`,
        banExpires: null,
        updatedAt: new Date(),
      })
      .where(and(eq(user.id, account.id), ne(user.banned, true)))
      .returning({ id: user.id });
    if (banned.length > 0) {
      // Same effect as the manual ban path: existing sessions stop working immediately.
      await db.delete(session).where(eq(session.userId, account.id));
      outcome = "auto_banned";
    } else {
      outcome = "already_banned";
    }
  } else if (isProtected) {
    outcome = "protected_account";
  }

  await recordSecurityEvent({
    event:
      outcome === "auto_banned"
        ? "generation_child_safety_auto_ban"
        : "generation_child_safety_flagged",
    outcome: "blocked",
    userId: account.id,
    reason: input.reason,
    policyVersion: input.policyVersion,
  });

  // Alert path: pino warn/error/fatal reaches Sentry. The prompt never appears here, in Sentry or
  // in the ban reason, because the audit trail does not need to copy offending material around.
  appLogger.error(
    {
      event: "child_safety_block",
      userId: account.id,
      verdict,
      outcome,
      priorBlocks,
      policyVersion: input.policyVersion,
    },
    "generation prompt blocked for child safety",
  );
}
