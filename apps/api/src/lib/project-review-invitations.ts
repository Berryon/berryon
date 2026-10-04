import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "../db";
import { projectReviewInvitations, projects } from "../db/schema";

export async function hasPendingReviewInvitation(email: string): Promise<boolean> {
  const [invitation] = await db
    .select({ id: projectReviewInvitations.id })
    .from(projectReviewInvitations)
    .innerJoin(projects, eq(projects.id, projectReviewInvitations.projectId))
    .where(
      and(
        eq(projectReviewInvitations.email, email.trim().toLowerCase()),
        isNull(projectReviewInvitations.revokedAt),
        isNull(projectReviewInvitations.acceptedAt),
        gt(projectReviewInvitations.expiresAt, new Date()),
        isNull(projects.deletedAt),
      ),
    )
    .limit(1);
  return !!invitation;
}
