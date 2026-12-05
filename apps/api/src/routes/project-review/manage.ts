import { zValidator } from "@hono/zod-validator";
import {
  reviewAccessSchema,
  reviewInviteRevokeSchema,
  reviewLinkSchema,
  reviewMemberRemoveSchema,
} from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import {
  projectReviewInvitations,
  projectReviewLinks,
  projectReviewMembers,
  projectReviewPresence,
  user,
} from "../../db/schema";
import { ok } from "../../lib/response";
import { hashToken, newToken, settings, withAccess } from "./helpers";

export const manageRoute = new Hono()
  .post("/settings", zValidator("json", reviewAccessSchema), async (c) =>
    ok(
      c,
      await withAccess(c, c.req.valid("json"), (tx, auth) => settings(tx, auth.project.id), true),
    ),
  )
  .post("/link", zValidator("json", reviewLinkSchema), async (c) => {
    const input = c.req.valid("json");
    return ok(
      c,
      await withAccess(
        c,
        input,
        async (tx) => {
          if (input.action === "disable")
            await tx
              .delete(projectReviewLinks)
              .where(eq(projectReviewLinks.projectId, input.projectId));
          else {
            const token = newToken();
            const query = tx
              .insert(projectReviewLinks)
              .values({ projectId: input.projectId, token, tokenHash: hashToken(token) });
            if (input.action === "reset")
              await query.onConflictDoUpdate({
                target: projectReviewLinks.projectId,
                set: { token, tokenHash: hashToken(token) },
              });
            else await query.onConflictDoNothing();
          }
          return settings(tx, input.projectId);
        },
        true,
      ),
    );
  })
  .post("/invite-revoke", zValidator("json", reviewInviteRevokeSchema), async (c) => {
    const input = c.req.valid("json");
    return ok(
      c,
      await withAccess(
        c,
        input,
        async (tx) => {
          await tx
            .update(projectReviewInvitations)
            .set({ revokedAt: new Date() })
            .where(
              and(
                eq(projectReviewInvitations.projectId, input.projectId),
                eq(projectReviewInvitations.id, input.invitationId),
                isNull(projectReviewInvitations.acceptedAt),
              ),
            );
          return { removed: true as const };
        },
        true,
      ),
    );
  })
  .post("/member-remove", zValidator("json", reviewMemberRemoveSchema), async (c) => {
    const input = c.req.valid("json");
    return ok(
      c,
      await withAccess(
        c,
        input,
        async (tx) => {
          await tx
            .delete(projectReviewMembers)
            .where(
              and(
                eq(projectReviewMembers.projectId, input.projectId),
                eq(projectReviewMembers.userId, input.userId),
              ),
            );
          await tx
            .delete(projectReviewPresence)
            .where(
              and(
                eq(projectReviewPresence.projectId, input.projectId),
                eq(projectReviewPresence.userId, input.userId),
              ),
            );
          // Consuming an accepted invitation again must never restore removed membership.
          const [member] = await tx
            .select({ email: user.email })
            .from(user)
            .where(eq(user.id, input.userId));
          if (member)
            await tx
              .update(projectReviewInvitations)
              .set({ revokedAt: new Date() })
              .where(
                and(
                  eq(projectReviewInvitations.projectId, input.projectId),
                  eq(projectReviewInvitations.email, member.email.trim().toLowerCase()),
                ),
              );
          return { removed: true as const };
        },
        true,
      ),
    );
  });
