import { zValidator } from "@hono/zod-validator";
import {
  type ReviewInvitationPreview,
  type ReviewSharedListResponse,
  reviewInvitationAccessSchema,
  reviewInviteSchema,
} from "@repo/shared";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../../db";
import { projectReviewInvitations, projectReviewMembers, projects, user } from "../../db/schema";
import { env } from "../../env";
import { getRegistrationEmailBlockReason } from "../../lib/email-risk";
import { getSessionOrMock, type SessionData } from "../../lib/mock-session";
import { checkRateLimit } from "../../lib/rate-limit";
import { ok } from "../../lib/response";
import { sendEmail } from "../../lib/transactional-email";
import { hashToken, newToken, type ReviewTx, reject, withAccess } from "./helpers";

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
function preview(
  invitation: typeof projectReviewInvitations.$inferSelect,
  project: { id: string; name: string },
  owner: { id: string; name: string; image: string | null },
  session: SessionData | null,
  canView = false,
): ReviewInvitationPreview {
  const [local, domain] = invitation.email.split("@");
  return {
    invitationId: invitation.id,
    projectId: project.id,
    projectName: project.name,
    owner,
    maskedEmail: `${local.slice(0, 1)}***@${domain}`,
    expiresAt: invitation.expiresAt.toISOString(),
    emailMatches:
      !!session?.user.emailVerified && session.user.email.trim().toLowerCase() === invitation.email,
    accepted: !!invitation.acceptedAt,
    canView,
  };
}
async function readInvitation(
  tx: ReviewTx,
  input: z.infer<typeof reviewInvitationAccessSchema>,
  session: SessionData | null,
  allowExistingAccess = false,
) {
  const lookup = input.token
    ? eq(projectReviewInvitations.tokenHash, hashToken(input.token))
    : eq(projectReviewInvitations.id, input.invitationId!);
  const [initial] = await tx
    .select({ projectId: projectReviewInvitations.projectId })
    .from(projectReviewInvitations)
    .where(lookup);
  if (!initial) reject(404, "Invitation unavailable");
  const [project] = await tx
    .select({ id: projects.id, name: projects.name, userId: projects.userId })
    .from(projects)
    .where(and(eq(projects.id, initial.projectId), isNull(projects.deletedAt)))
    .for("update");
  if (!project) reject(404, "Invitation unavailable");
  const [invitation] = await tx.select().from(projectReviewInvitations).where(lookup).for("update");
  if (!invitation) reject(404, "Invitation unavailable");
  const [member] = session
    ? await tx
        .select({ id: projectReviewMembers.userId })
        .from(projectReviewMembers)
        .where(
          and(
            eq(projectReviewMembers.projectId, project.id),
            eq(projectReviewMembers.userId, session.user.id),
          ),
        )
    : [];
  const canView = session?.user.id === project.userId || !!member;
  if (
    !(allowExistingAccess && canView) &&
    (invitation.revokedAt || invitation.expiresAt <= new Date())
  )
    reject(404, "Invitation unavailable");
  if (
    !input.token &&
    !(allowExistingAccess && canView) &&
    (!session?.user.emailVerified || session.user.email.trim().toLowerCase() !== invitation.email)
  )
    reject(403, "Use the verified invited email");
  const [owner] = await tx
    .select({ id: user.id, name: user.name, image: user.image })
    .from(user)
    .where(eq(user.id, project.userId));
  return { invitation, project, owner, canView };
}
export const invitationsRoute = new Hono()
  .post("/invite", zValidator("json", reviewInviteSchema), async (c) => {
    const input = c.req.valid("json");
    const token = newToken();
    const email = input.email.toLowerCase();
    const result = await withAccess(
      c,
      input,
      async (tx, auth, session) => {
        if (session?.user.email.trim().toLowerCase() === email)
          reject(409, "The owner already has access");
        const [account] = await tx.select({ id: user.id }).from(user).where(eq(user.email, email));
        if (!account && getRegistrationEmailBlockReason(email) === "disposable_email_domain")
          reject(409, "Disposable email addresses cannot accept invitations");
        const [member] = await tx
          .select({ id: user.id })
          .from(projectReviewMembers)
          .innerJoin(user, eq(user.id, projectReviewMembers.userId))
          .where(and(eq(projectReviewMembers.projectId, input.projectId), eq(user.email, email)));
        if (member) reject(409, "This person is already a member");
        const [previous] = await tx
          .select({ createdAt: projectReviewInvitations.createdAt })
          .from(projectReviewInvitations)
          .where(
            and(
              eq(projectReviewInvitations.projectId, input.projectId),
              eq(projectReviewInvitations.email, email),
            ),
          );
        if (previous && Date.now() - previous.createdAt.getTime() < 30000) {
          c.header("Retry-After", "30");
          reject(429, "Wait before resending this invitation");
        }
        // ponytail: per-process owner cap is a soft mail-abuse guard; use shared limiting for large multi-instance deployments.
        const limit = checkRateLimit(`project-review-invite:${session!.user.id}`, {
          maxRequests: 20,
          windowMs: 3600000,
        });
        if (limit.limited) {
          c.header("Retry-After", String(Math.ceil(limit.resetMs / 1000)));
          reject(429, "Too many invitations");
        }
        const values = {
          projectId: input.projectId,
          email,
          tokenHash: hashToken(token),
          status: "pending" as const,
          expiresAt: new Date(Date.now() + 7 * 86400000),
          revokedAt: null,
          acceptedAt: null,
          createdAt: new Date(),
        };
        const [invitation] = await tx
          .insert(projectReviewInvitations)
          .values(values)
          .onConflictDoUpdate({
            target: [projectReviewInvitations.projectId, projectReviewInvitations.email],
            set: values,
          })
          .returning();
        return { invitation, projectName: auth.project.name, ownerName: session!.user.name };
      },
      true,
    );
    let status: "sent" | "failed" = "sent";
    const url = `${env.FRONTEND_URL.replace(/\/$/, "")}/review/invite/${encodeURIComponent(token)}`;
    try {
      await sendEmail(
        email,
        `Invitation to review ${result.projectName}`,
        `<p>${escapeHtml(result.ownerName)} invited you to view and comment on ${escapeHtml(result.projectName)}.</p><p><a href="${escapeHtml(url)}">Accept invitation</a></p><p>Sign in with your verified invited email. This invitation expires in 7 days.</p>`,
      );
    } catch {
      status = "failed";
    }
    // A slow sender must not overwrite the delivery state of a newer resend.
    await db
      .update(projectReviewInvitations)
      .set({ status })
      .where(
        and(
          eq(projectReviewInvitations.id, result.invitation.id),
          eq(projectReviewInvitations.tokenHash, hashToken(token)),
        ),
      );
    return ok(c, {
      invitation: {
        id: result.invitation.id,
        email,
        status,
        expiresAt: result.invitation.expiresAt.toISOString(),
        createdAt: result.invitation.createdAt.toISOString(),
      },
    });
  })
  .post("/invite-preview", zValidator("json", reviewInvitationAccessSchema), async (c) => {
    const session = await getSessionOrMock(c);
    return ok(
      c,
      await db.transaction(async (tx) => {
        const { invitation, project, owner, canView } = await readInvitation(
          tx,
          c.req.valid("json"),
          session,
          true,
        );
        return preview(invitation, project, owner, session, canView);
      }),
    );
  })
  .post("/invite-accept", zValidator("json", reviewInvitationAccessSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) reject(401, "Sign in to accept");
    return ok(
      c,
      await db.transaction(async (tx) => {
        const { invitation, project } = await readInvitation(tx, c.req.valid("json"), session);
        if (
          !session.user.emailVerified ||
          session.user.email.trim().toLowerCase() !== invitation.email
        )
          reject(403, "Use the verified invited email");
        if (invitation.acceptedAt) {
          const [member] = await tx
            .select()
            .from(projectReviewMembers)
            .where(
              and(
                eq(projectReviewMembers.projectId, project.id),
                eq(projectReviewMembers.userId, session.user.id),
              ),
            );
          if (!member) reject(403, "Membership ended");
        } else {
          await tx
            .insert(projectReviewMembers)
            .values({ projectId: project.id, userId: session.user.id })
            .onConflictDoNothing();
          await tx
            .update(projectReviewInvitations)
            .set({ acceptedAt: new Date() })
            .where(eq(projectReviewInvitations.id, invitation.id));
        }
        return { projectId: project.id };
      }),
    );
  })
  .post("/shared-list", zValidator("json", z.object({})), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) reject(401, "Sign in to view shared projects");
    const shared = await db
      .select({
        id: projects.id,
        name: projects.name,
        updatedAt: projects.updatedAt,
        owner: { id: user.id, name: user.name, image: user.image },
      })
      .from(projectReviewMembers)
      .innerJoin(projects, eq(projects.id, projectReviewMembers.projectId))
      .innerJoin(user, eq(user.id, projects.userId))
      .where(and(eq(projectReviewMembers.userId, session.user.id), isNull(projects.deletedAt)))
      .orderBy(desc(projects.updatedAt));
    const pending = session.user.emailVerified
      ? await db
          .select({
            invitation: projectReviewInvitations,
            project: { id: projects.id, name: projects.name },
            owner: { id: user.id, name: user.name, image: user.image },
          })
          .from(projectReviewInvitations)
          .innerJoin(projects, eq(projects.id, projectReviewInvitations.projectId))
          .innerJoin(user, eq(user.id, projects.userId))
          .where(
            and(
              eq(projectReviewInvitations.email, session.user.email.trim().toLowerCase()),
              isNull(projectReviewInvitations.acceptedAt),
              isNull(projectReviewInvitations.revokedAt),
              gt(projectReviewInvitations.expiresAt, new Date()),
              isNull(projects.deletedAt),
            ),
          )
      : [];
    const response: ReviewSharedListResponse = {
      projects: shared.map((p) => ({ ...p, updatedAt: p.updatedAt.toISOString() })),
      invitations: pending.map((v) => preview(v.invitation, v.project, v.owner, session)),
    };
    return ok(c, response);
  });
