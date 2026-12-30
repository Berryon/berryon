import { zValidator } from "@hono/zod-validator";
import {
  reviewCommentAddSchema,
  reviewCommentDeleteSchema,
  reviewCommentEditSchema,
  reviewThreadResolveSchema,
} from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { projectReviewComments, projectReviewThreads } from "../../db/schema";
import { publishRealtimeEvent } from "../../lib/realtime-bus";
import { ok } from "../../lib/response";
import { limitFlowComments, toStoredFlowAnchor } from "./flow-comments";
import { reject, withAccess } from "./helpers";

export const commentsRoute = new Hono()
  .post("/comment-add", zValidator("json", reviewCommentAddSchema), async (c) => {
    const input = c.req.valid("json");
    const result = await withAccess(c, input, async (tx, { flow }, session) => {
      if (!session) reject(401, "Sign in to comment");
      const [existing] = await tx
        .select({
          commentId: projectReviewComments.id,
          threadId: projectReviewComments.threadId,
          projectId: projectReviewThreads.projectId,
        })
        .from(projectReviewComments)
        .innerJoin(
          projectReviewThreads,
          eq(projectReviewThreads.id, projectReviewComments.threadId),
        )
        .where(
          and(
            eq(projectReviewComments.authorId, session.user.id),
            eq(projectReviewComments.clientMutationId, input.clientMutationId),
          ),
        );
      if (existing) {
        if (
          existing.projectId !== input.projectId ||
          (input.threadId && existing.threadId !== input.threadId)
        )
          reject(409, "Mutation belongs to another discussion");
        return { threadId: existing.threadId, commentId: existing.commentId };
      }
      if (flow) limitFlowComments(flow, session.user.id);
      let threadId = input.threadId;
      if (threadId) {
        const [thread] = await tx
          .select({ id: projectReviewThreads.id })
          .from(projectReviewThreads)
          .where(
            and(
              eq(projectReviewThreads.id, threadId),
              eq(projectReviewThreads.projectId, input.projectId),
            ),
          );
        if (!thread) reject(404, "Discussion not found");
      } else {
        const [thread] = await tx
          .insert(projectReviewThreads)
          .values({
            projectId: input.projectId,
            authorId: session.user.id,
            anchor: flow
              ? await toStoredFlowAnchor(tx, input.projectId, flow, input.anchor!)
              : input.anchor!,
          })
          .returning({ id: projectReviewThreads.id });
        threadId = thread.id;
      }
      const [comment] = await tx
        .insert(projectReviewComments)
        .values({
          threadId,
          authorId: session.user.id,
          clientMutationId: input.clientMutationId,
          body: input.body,
        })
        .returning({ id: projectReviewComments.id });
      return { threadId, commentId: comment.id };
    });
    publishRealtimeEvent({ kind: "project_review", projectId: input.projectId });
    return ok(c, result);
  })
  .post("/comment-edit", zValidator("json", reviewCommentEditSchema), async (c) => {
    const input = c.req.valid("json");
    const result = await withAccess(c, input, async (tx, _auth, session) => {
      if (!session) reject(401, "Sign in to edit");
      const [comment] = await tx
        .select({ id: projectReviewComments.id, authorId: projectReviewComments.authorId })
        .from(projectReviewComments)
        .innerJoin(
          projectReviewThreads,
          eq(projectReviewThreads.id, projectReviewComments.threadId),
        )
        .where(
          and(
            eq(projectReviewComments.id, input.commentId),
            eq(projectReviewThreads.projectId, input.projectId),
            isNull(projectReviewComments.deletedAt),
          ),
        );
      if (!comment) reject(404, "Comment not found");
      if (comment.authorId !== session.user.id) reject(403, "Only the author can edit");
      await tx
        .update(projectReviewComments)
        .set({ body: input.body, updatedAt: new Date() })
        .where(eq(projectReviewComments.id, comment.id));
      return { updated: true as const };
    });
    publishRealtimeEvent({ kind: "project_review", projectId: input.projectId });
    return ok(c, result);
  })
  .post("/comment-delete", zValidator("json", reviewCommentDeleteSchema), async (c) => {
    const input = c.req.valid("json");
    const result = await withAccess(c, input, async (tx, auth, session) => {
      if (!session) reject(401, "Sign in to delete");
      const [comment] = await tx
        .select({ id: projectReviewComments.id, authorId: projectReviewComments.authorId })
        .from(projectReviewComments)
        .innerJoin(
          projectReviewThreads,
          eq(projectReviewThreads.id, projectReviewComments.threadId),
        )
        .where(
          and(
            eq(projectReviewComments.id, input.commentId),
            eq(projectReviewThreads.projectId, input.projectId),
          ),
        );
      if (!comment) reject(404, "Comment not found");
      if (!auth.isOwner && comment.authorId !== session.user.id)
        reject(403, "Only the author or owner can delete");
      await tx
        .update(projectReviewComments)
        .set({ body: "", deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(projectReviewComments.id, comment.id));
      return { updated: true as const };
    });
    publishRealtimeEvent({ kind: "project_review", projectId: input.projectId });
    return ok(c, result);
  })
  .post("/thread-resolve", zValidator("json", reviewThreadResolveSchema), async (c) => {
    const input = c.req.valid("json");
    const result = await withAccess(c, input, async (tx, auth, session) => {
      if (!session) reject(401, "Sign in to resolve");
      const [thread] = await tx
        .select()
        .from(projectReviewThreads)
        .where(
          and(
            eq(projectReviewThreads.id, input.threadId),
            eq(projectReviewThreads.projectId, input.projectId),
          ),
        );
      if (!thread) reject(404, "Discussion not found");
      if (!auth.isOwner && thread.authorId !== session.user.id)
        reject(403, "Only the discussion author or owner can resolve");
      await tx
        .update(projectReviewThreads)
        .set({ resolved: input.resolved })
        .where(eq(projectReviewThreads.id, thread.id));
      return { updated: true as const };
    });
    publishRealtimeEvent({ kind: "project_review", projectId: input.projectId });
    return ok(c, result);
  });
