import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { ReviewAccess, ReviewIdentity, ReviewSettingsResponse } from "@repo/shared";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { db } from "../../db";
import {
  flowShareLinks,
  projectReviewInvitations,
  projectReviewLinks,
  projectReviewMembers,
  projects,
  user,
} from "../../db/schema";
import { getSessionOrMock, type SessionData } from "../../lib/mock-session";

export type ReviewTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
export const identity = (v: {
  id: string;
  name: string;
  image?: string | null;
}): ReviewIdentity => ({ id: v.id, name: v.name, image: v.image ?? null });
export function reject(status: 401 | 402 | 403 | 404 | 409 | 429, message: string): never {
  throw new HTTPException(status, { message });
}
export function tokensMatch(token: string, hash: string): boolean {
  const actual = hashToken(token);
  return actual.length === hash.length && timingSafeEqual(Buffer.from(actual), Buffer.from(hash));
}
export interface FlowAccess {
  token: string | null;
}
export async function authorize(
  tx: ReviewTx,
  access: ReviewAccess,
  session: SessionData | null,
  ownerOnly = false,
  lock: "update" | "share" = "update",
) {
  // Lock before reading permissions so a waiting sync observes committed revocations.
  const [project] = await tx
    .select({
      id: projects.id,
      name: projects.name,
      userId: projects.userId,
      revision: projects.reviewRevision,
      editorType: projects.editorType,
    })
    .from(projects)
    .where(and(eq(projects.id, access.projectId), isNull(projects.deletedAt)))
    .for(lock);
  if (!project) reject(404, "Project not found");
  const isOwner = session?.user.id === project.userId;
  if (project.editorType === "flow") {
    const { token = null } = access;
    const [link] = await tx
      .select({ tokenHash: flowShareLinks.tokenHash })
      .from(flowShareLinks)
      .where(eq(flowShareLinks.projectId, project.id));
    const allowed = token ? !!link && tokensMatch(token, link.tokenHash) : isOwner;
    if (!allowed) reject(404, "Not found");
    if (ownerOnly && !isOwner) reject(session ? 403 : 401, "Owner access required");
    const flow: FlowAccess = { token };
    return { project, isOwner, flow, linkHash: null, currentLinkHash: null };
  }
  if (ownerOnly && !isOwner) reject(session ? 403 : 401, "Owner access required");
  const [link] = await tx
    .select({ tokenHash: projectReviewLinks.tokenHash })
    .from(projectReviewLinks)
    .where(eq(projectReviewLinks.projectId, project.id));
  const [member] =
    session && !isOwner
      ? await tx
          .select({ userId: projectReviewMembers.userId })
          .from(projectReviewMembers)
          .where(
            and(
              eq(projectReviewMembers.projectId, project.id),
              eq(projectReviewMembers.userId, session.user.id),
            ),
          )
      : [];
  const hasLink = !!(access.token && link && tokensMatch(access.token, link.tokenHash));
  if (!isOwner && !member && !hasLink) reject(403, "Access has ended");
  return {
    project,
    isOwner,
    flow: null,
    linkHash: hasLink ? link!.tokenHash : null,
    currentLinkHash: link?.tokenHash ?? null,
  };
}
export async function withAccess<T>(
  c: Context,
  access: ReviewAccess,
  fn: (
    tx: ReviewTx,
    auth: Awaited<ReturnType<typeof authorize>>,
    session: SessionData | null,
  ) => Promise<T>,
  ownerOnly = false,
  lock: "update" | "share" = "update",
) {
  const session = await getSessionOrMock(c);
  return db.transaction(async (tx) =>
    fn(tx, await authorize(tx, access, session, ownerOnly, lock), session),
  );
}
export async function settings(tx: ReviewTx, projectId: string): Promise<ReviewSettingsResponse> {
  const [link] = await tx
    .select({ token: projectReviewLinks.token })
    .from(projectReviewLinks)
    .where(eq(projectReviewLinks.projectId, projectId));
  const members = await tx
    .select({ id: user.id, name: user.name, image: user.image })
    .from(projectReviewMembers)
    .innerJoin(user, eq(user.id, projectReviewMembers.userId))
    .where(eq(projectReviewMembers.projectId, projectId));
  const invitations = await tx
    .select()
    .from(projectReviewInvitations)
    .where(
      and(
        eq(projectReviewInvitations.projectId, projectId),
        isNull(projectReviewInvitations.acceptedAt),
        isNull(projectReviewInvitations.revokedAt),
        gt(projectReviewInvitations.expiresAt, new Date()),
      ),
    );
  return {
    linkEnabled: !!link,
    token: link?.token ?? null,
    members,
    invitations: invitations.map((v) => ({
      id: v.id,
      email: v.email,
      status: v.status,
      expiresAt: v.expiresAt.toISOString(),
      createdAt: v.createdAt.toISOString(),
    })),
  };
}
