import { createHmac } from "node:crypto";
import type { ReviewAnchor, ReviewSyncResponse, ReviewThread } from "@repo/shared";
import { asc, eq, sql } from "drizzle-orm";
import { projectReviewComments, projectReviewThreads, projects, user } from "../../db/schema";
import type { SessionData } from "../../lib/mock-session";
import { checkRateLimit } from "../../lib/rate-limit";
import { type FlowAccess, type ReviewTx, reject } from "./helpers";

const FLOW_PAGE = "flow";

export const flowHandle = (token: string, key: string) =>
  createHmac("sha256", token).update(key).digest("hex");
export const flowNodeHandle = (token: string, nodeId: string) =>
  flowHandle(token, `node:${nodeId}`).slice(0, 32);
const flowPersonHandle = (token: string, userId: string) =>
  flowHandle(token, `user:${userId}`).slice(0, 32);

export function limitFlowComments({ token }: FlowAccess, userId: string) {
  if (!token) return;
  const limit = checkRateLimit(`flow-comment:user:${userId}`, {
    windowMs: 60_000,
    maxRequests: 20,
  });
  if (limit.limited) reject(429, "Too many comments. Try again in a minute.");
}

export async function toStoredFlowAnchor(
  tx: ReviewTx,
  projectId: string,
  { token }: FlowAccess,
  anchor: ReviewAnchor,
): Promise<ReviewAnchor> {
  const { shapeId, x, y, localX, localY } = anchor;
  if (!shapeId) return { pageId: FLOW_PAGE, x, y };
  if (!token) return { pageId: FLOW_PAGE, x, y, shapeId, localX, localY };
  const nodes = sql`${projects.canvasData}->'nodes'`;
  const [stored] = await tx
    .select({
      ids: sql<string[]>`case when json_typeof(${nodes}) = 'array'
        then array(select node->>'id' from json_array_elements(${nodes}) node) else '{}' end`,
    })
    .from(projects)
    .where(eq(projects.id, projectId));
  const nodeId = stored?.ids.find((id) => flowNodeHandle(token, id) === shapeId);
  if (!nodeId) reject(409, "This node is no longer on the canvas");
  return { pageId: FLOW_PAGE, x, y, shapeId: nodeId, localX, localY };
}

export async function readReviewThreads(tx: ReviewTx, projectId: string): Promise<ReviewThread[]> {
  const rows = await tx
    .select()
    .from(projectReviewThreads)
    .where(eq(projectReviewThreads.projectId, projectId))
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
        .where(eq(projectReviewThreads.projectId, projectId))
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
  return rows.map((t) => ({
    id: t.id,
    authorId: t.authorId,
    anchor: t.anchor,
    resolved: t.resolved,
    createdAt: t.createdAt.toISOString(),
    comments: grouped.get(t.id) ?? [],
  }));
}

export function presentFlowThreads(
  threads: ReviewThread[],
  token: string | null,
  viewerId: string | null,
): ReviewThread[] {
  const live = threads.filter(({ comments }) => comments.some(({ deleted }) => !deleted));
  if (!token) return live;
  const personId = (id: string) => (id === viewerId ? id : flowPersonHandle(token, id));
  return live.map((thread) => ({
    ...thread,
    authorId: personId(thread.authorId),
    anchor: {
      ...thread.anchor,
      ...(thread.anchor.shapeId && { shapeId: flowNodeHandle(token, thread.anchor.shapeId) }),
    },
    comments: thread.comments.map((comment) => ({
      ...comment,
      author: {
        id: personId(comment.author.id),
        name: comment.author.name.includes("@") ? "" : comment.author.name,
        image: null,
      },
    })),
  }));
}

export async function syncFlowComments(
  tx: ReviewTx,
  project: { id: string; name: string; userId: string; revision: number },
  { token }: FlowAccess,
  isOwner: boolean,
  session: SessionData | null,
): Promise<ReviewSyncResponse> {
  const viewerId = session?.user.id ?? null;
  const ownerId = token ? flowPersonHandle(token, project.userId) : project.userId;
  return {
    project: { id: project.id, name: project.name, owner: { id: ownerId, name: "", image: null } },
    viewer: { id: viewerId, isOwner, canComment: !!session },
    revision: String(project.revision),
    presence: [],
    threads: presentFlowThreads(await readReviewThreads(tx, project.id), token, viewerId),
  };
}
