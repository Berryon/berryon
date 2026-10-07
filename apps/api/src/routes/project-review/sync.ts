import { zValidator } from "@hono/zod-validator";
import { type ReviewSyncResponse, type ReviewThread, reviewSyncSchema } from "@repo/shared";
import { and, asc, desc, eq, gt, isNull, lt } from "drizzle-orm";
import { Hono } from "hono";
import {
  projectReviewComments,
  projectReviewMembers,
  projectReviewPresence,
  projectReviewThreads,
  projects,
  user,
} from "../../db/schema";
import { ok } from "../../lib/response";
import { reviewDocument } from "./document";
import { reject, withAccess } from "./helpers";

export const syncRoute = new Hono().post(
  "/sync",
  zValidator("json", reviewSyncSchema),
  async (c) => {
    const input = c.req.valid("json");
    const result = await withAccess(
      c,
      input,
      async (tx, auth, session): Promise<ReviewSyncResponse> => {
        const now = new Date();
        const presence = {
          projectId: input.projectId,
          connectionId: input.connectionId,
          userId: session?.user.id ?? null,
          linkHash: auth.linkHash,
          camera: input.camera ?? null,
          expiresAt: new Date(now.getTime() + 15000),
        };
        const updatedPresence = await tx
          .insert(projectReviewPresence)
          .values(presence)
          .onConflictDoUpdate({
            target: [projectReviewPresence.projectId, projectReviewPresence.connectionId],
            set: presence,
            setWhere: session
              ? eq(projectReviewPresence.userId, session.user.id)
              : isNull(projectReviewPresence.userId),
          })
          .returning({ connectionId: projectReviewPresence.connectionId });
        if (!updatedPresence.length) reject(409, "Connection belongs to another viewer");
        await tx
          .delete(projectReviewPresence)
          .where(
            and(
              eq(projectReviewPresence.projectId, input.projectId),
              lt(projectReviewPresence.expiresAt, now),
            ),
          );
        const online = await tx
          .select({
            connectionId: projectReviewPresence.connectionId,
            userId: projectReviewPresence.userId,
            camera: projectReviewPresence.camera,
            linkHash: projectReviewPresence.linkHash,
            id: user.id,
            name: user.name,
            image: user.image,
          })
          .from(projectReviewPresence)
          .leftJoin(user, eq(user.id, projectReviewPresence.userId))
          .where(
            and(
              eq(projectReviewPresence.projectId, input.projectId),
              gt(projectReviewPresence.expiresAt, now),
            ),
          )
          .orderBy(desc(projectReviewPresence.expiresAt), asc(projectReviewPresence.connectionId));
        const members = new Set(
          (
            await tx
              .select({ id: projectReviewMembers.userId })
              .from(projectReviewMembers)
              .where(eq(projectReviewMembers.projectId, input.projectId))
          ).map((m) => m.id),
        );
        const [owner] = await tx
          .select({ id: user.id, name: user.name, image: user.image })
          .from(user)
          .where(eq(user.id, auth.project.userId));
        const rows = await tx
          .select()
          .from(projectReviewThreads)
          .where(eq(projectReviewThreads.projectId, input.projectId))
          .orderBy(asc(projectReviewThreads.createdAt));
        const comments = await tx
          .select({
            comment: projectReviewComments,
            author: { id: user.id, name: user.name, image: user.image },
          })
          .from(projectReviewComments)
          .innerJoin(user, eq(user.id, projectReviewComments.authorId))
          .innerJoin(
            projectReviewThreads,
            eq(projectReviewThreads.id, projectReviewComments.threadId),
          )
          .where(eq(projectReviewThreads.projectId, input.projectId))
          .orderBy(asc(projectReviewComments.createdAt));
        const grouped = new Map<string, ReviewThread["comments"]>();
        for (const { comment, author } of comments) {
          const bucket = grouped.get(comment.threadId) ?? [];
          bucket.push({
            id: comment.id,
            author,
            body: comment.deletedAt ? "" : comment.body,
            deleted: !!comment.deletedAt,
            createdAt: comment.createdAt.toISOString(),
            updatedAt: comment.updatedAt.toISOString(),
          });
          grouped.set(comment.threadId, bucket);
        }
        const revision = String(auth.project.revision);
        const response: ReviewSyncResponse = {
          project: { id: auth.project.id, name: auth.project.name, owner },
          viewer: { id: session?.user.id ?? null, isOwner: auth.isOwner, canComment: !!session },
          revision,
          presence: online
            .filter(
              (p) =>
                p.userId === owner.id ||
                (p.userId && members.has(p.userId)) ||
                (p.linkHash && p.linkHash === auth.currentLinkHash),
            )
            .map((p) => ({
              connectionId: p.connectionId,
              user: p.id && p.name ? { id: p.id, name: p.name, image: p.image } : null,
              isOwner: p.userId === owner.id,
              camera: p.camera,
            })),
          threads: rows.map((t) => ({
            id: t.id,
            authorId: t.authorId,
            anchor: t.anchor,
            resolved: t.resolved,
            createdAt: t.createdAt.toISOString(),
            comments: grouped.get(t.id) ?? [],
          })),
        };
        if (input.knownRevision !== revision) {
          const [stored] = await tx
            .select({ canvas: projects.canvasData })
            .from(projects)
            .where(eq(projects.id, input.projectId));
          response.document = reviewDocument(stored.canvas);
        }
        return response;
      },
    );
    return ok(c, result);
  },
);
