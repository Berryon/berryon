import { zValidator } from "@hono/zod-validator";
import { type ReviewSyncResponse, type ReviewThread, reviewSyncSchema } from "@repo/shared";
import { and, asc, desc, eq, gt, inArray, isNull, lt } from "drizzle-orm";
import { Hono } from "hono";
import {
  projectReviewComments,
  projectReviewMembers,
  projectReviewPresence,
  projectReviewThreads,
  projects,
  user,
} from "../../db/schema";
import { resolveMediaKeys } from "../../lib/media-storage-normalize";
import { ok } from "../../lib/response";
import { reviewDocument } from "./document";
import { reject, withAccess } from "./helpers";

const PRESENCE_PRUNE_INTERVAL_MS = 10_000;
const lastPresencePruneAt = new Map<string, number>();

function shouldPruneExpiredPresence(projectId: string, nowMs: number): boolean {
  if (process.env.NODE_ENV === "test") return true;
  const last = lastPresencePruneAt.get(projectId) ?? 0;
  if (nowMs - last < PRESENCE_PRUNE_INTERVAL_MS) return false;
  if (lastPresencePruneAt.size >= 2_000) {
    const oldest = lastPresencePruneAt.keys().next().value;
    if (oldest !== undefined) lastPresencePruneAt.delete(oldest);
  }
  lastPresencePruneAt.set(projectId, nowMs);
  return true;
}

export const syncRoute = new Hono().post(
  "/sync",
  zValidator("json", reviewSyncSchema),
  async (c) => {
    const input = c.req.valid("json");
    const { response, rawCanvas } = await withAccess(
      c,
      input,
      async (tx, auth, session): Promise<{ response: ReviewSyncResponse; rawCanvas?: unknown }> => {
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
        if (shouldPruneExpiredPresence(input.projectId, now.getTime())) {
          const expired = tx
            .select({ connectionId: projectReviewPresence.connectionId })
            .from(projectReviewPresence)
            .where(
              and(
                eq(projectReviewPresence.projectId, input.projectId),
                lt(projectReviewPresence.expiresAt, now),
              ),
            )
            .for("update", { skipLocked: true });
          await tx
            .delete(projectReviewPresence)
            .where(
              and(
                eq(projectReviewPresence.projectId, input.projectId),
                inArray(projectReviewPresence.connectionId, expired),
              ),
            );
        }
        const online = await tx
          .select({
            connectionId: projectReviewPresence.connectionId,
            userId: projectReviewPresence.userId,
            camera: projectReviewPresence.camera,
            linkHash: projectReviewPresence.linkHash,
            memberId: projectReviewMembers.userId,
            id: user.id,
            name: user.name,
            image: user.image,
          })
          .from(projectReviewPresence)
          .leftJoin(user, eq(user.id, projectReviewPresence.userId))
          .leftJoin(
            projectReviewMembers,
            and(
              eq(projectReviewMembers.projectId, projectReviewPresence.projectId),
              eq(projectReviewMembers.userId, projectReviewPresence.userId),
            ),
          )
          .where(
            and(
              eq(projectReviewPresence.projectId, input.projectId),
              gt(projectReviewPresence.expiresAt, now),
            ),
          )
          .orderBy(desc(projectReviewPresence.expiresAt), asc(projectReviewPresence.connectionId));
        const onlineOwner = online.find((person) => person.id === auth.project.userId);
        let owner =
          onlineOwner?.id && onlineOwner.name
            ? { id: onlineOwner.id, name: onlineOwner.name, image: onlineOwner.image }
            : undefined;
        if (!owner) {
          [owner] = await tx
            .select({ id: user.id, name: user.name, image: user.image })
            .from(user)
            .where(eq(user.id, auth.project.userId));
        }
        const rows = await tx
          .select()
          .from(projectReviewThreads)
          .where(eq(projectReviewThreads.projectId, input.projectId))
          .orderBy(asc(projectReviewThreads.createdAt));
        const comments = rows.length
          ? await tx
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
              .orderBy(asc(projectReviewComments.createdAt))
          : [];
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
                p.memberId ||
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
        let rawCanvas: unknown;
        const skipDocument = auth.isOwner && input.includeDocument === false;
        if (!skipDocument && input.knownRevision !== revision) {
          const [stored] = await tx
            .select({ canvas: projects.canvasData })
            .from(projects)
            .where(eq(projects.id, input.projectId));
          rawCanvas = stored?.canvas;
        }
        return { response, rawCanvas };
      },
      false,
      "share",
    );
    if (rawCanvas !== undefined) {
      response.document = reviewDocument(resolveMediaKeys(rawCanvas));
    }
    return ok(c, response);
  },
);
