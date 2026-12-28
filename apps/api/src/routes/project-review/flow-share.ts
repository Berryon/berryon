import { createHmac, randomUUID } from "node:crypto";
import { zValidator } from "@hono/zod-validator";
import {
  createProjectSchema,
  mapFlowMedia,
  mediaKeyFromUrl,
  migrateNodeFlowDocument,
  nodeFlowStoredDocumentSchema,
  type SharedFlow,
  toFlowShowcaseDocument,
} from "@repo/shared";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../../db";
import { flowShareCopies, flowShareLinks, mediaUploads, projects, user } from "../../db/schema";
import { createProject } from "../../lib/create-project";
import {
  accessibleMediaResourceKeys,
  readVerifiedImageDimensions,
} from "../../lib/media-resource-access";
import { resolveMediaKeys } from "../../lib/media-storage-normalize";
import { mediaCdnUrl } from "../../lib/media-url";
import { getSessionOrMock } from "../../lib/mock-session";
import { isReviewMediaType, streamReviewMedia } from "../../lib/r2";
import { errors, ok } from "../../lib/response";
import { checkWorkspaceStorageQuota, incrementCanvasUpload } from "../../lib/storage-service";
import { ipRateLimit } from "../../middleware/rate-limit";
import type { IR2Service } from "../../services/types";
import { hashToken, newToken, type ReviewTx, reject, tokensMatch } from "./helpers";

const ownerInput = z.strictObject({
  projectId: z.guid(),
  action: z.enum(["settings", "enable", "disable", "allow", "deny"]),
});
const access = z.strictObject({ projectId: z.guid(), token: z.string().max(128) });
const copyInput = access.extend({ mutationId: z.uuid() });
const missing = (): never => reject(404, "Not found");
const flow = (id: string) =>
  and(eq(projects.id, id), eq(projects.editorType, "flow"), isNull(projects.deletedAt));
const handle = (token: string, key: string) =>
  createHmac("sha256", token).update(key).digest("hex");

async function manage(
  tx: ReviewTx,
  userId: string,
  { projectId, action }: z.infer<typeof ownerInput>,
) {
  const [project] = await tx
    .select({ id: projects.id })
    .from(projects)
    .where(and(flow(projectId), eq(projects.userId, userId)))
    .for("update");
  if (!project) return missing();
  const match = eq(flowShareLinks.projectId, projectId);
  if (action === "disable") await tx.delete(flowShareLinks).where(match);
  if (action === "enable") {
    const token = newToken();
    await tx
      .insert(flowShareLinks)
      .values({ projectId, token, tokenHash: hashToken(token) })
      .onConflictDoNothing();
  }
  if (action === "allow" || action === "deny")
    await tx
      .update(flowShareLinks)
      .set({ allowCopy: action === "allow" })
      .where(match);
  const [link] = await tx.select().from(flowShareLinks).where(match);
  return { token: link?.token ?? null, allowCopy: link?.allowCopy ?? false };
}

async function readFlow(
  tx: ReviewTx,
  projectId: string,
  credential: { token: string } | { media: string },
) {
  const [row] = await tx
    .select({
      link: flowShareLinks,
      owner: projects.userId,
      name: projects.name,
      canvas: projects.canvasData,
    })
    .from(projects)
    .innerJoin(flowShareLinks, eq(flowShareLinks.projectId, projects.id))
    .where(flow(projectId))
    .for("share");
  if (!row || ("token" in credential && !tokensMatch(credential.token, row.link.tokenHash)))
    return missing();
  const parsed = nodeFlowStoredDocumentSchema.safeParse(resolveMediaKeys(row.canvas));
  if (!parsed.success) return missing();
  const document = toFlowShowcaseDocument(migrateNodeFlowDocument(parsed.data));
  const keys = new Set<string>();
  let invalid = false;
  mapFlowMedia(document, (url) => {
    const key = mediaKeyFromUrl(url);
    if (key) keys.add(key);
    else invalid = true;
    return url;
  });
  const permitted = await accessibleMediaResourceKeys(row.owner, [...keys], {
    reader: tx,
    includeShowcases: false,
  });
  const media = new Map<string, string>();
  for (const key of permitted) media.set(key, handle(row.link.token, key));
  return {
    name: row.name,
    link: row.link,
    document,
    media,
    complete: !invalid && keys.size === permitted.size,
  };
}

function view({ document, name, link, media }: Awaited<ReturnType<typeof readFlow>>): SharedFlow {
  const display = (url: string) => media.get(mediaKeyFromUrl(url) ?? "") ?? null;
  const ids = new Map(document.nodes.map(({ id }, index) => [id, String(index)]));
  return {
    name,
    allowCopy: link.allowCopy,
    nodes: document.nodes.map(({ id, type, position, size, title, text, draft, media }) => ({
      id: ids.get(id)!,
      type,
      position,
      size,
      title,
      text,
      prompt: draft.prompt,
      negativePrompt: draft.image?.negativePrompt,
      media: media ? display(media.url) : null,
      references: (draft.promptParts ?? []).flatMap((part) =>
        part.type === "asset" ? [{ title: part.title, media: display(part.media.url) }] : [],
      ),
    })),
    edges: document.edges.map(({ source, target }, index) => ({
      id: String(index),
      source: ids.get(source)!,
      target: ids.get(target)!,
    })),
  };
}

async function copyFlow(userId: string, input: z.infer<typeof copyInput>, storage: IR2Service) {
  const { projectId, token, mutationId } = input;
  const identity = { userId, mutationId, tokenHash: hashToken(token) };
  async function prepare(tx: ReviewTx) {
    const source = await readFlow(tx, projectId, { token });
    if (!source.link.allowCopy) reject(403, "Copying disabled");
    const [receipt] = await tx
      .select({ projectId: flowShareCopies.projectId })
      .from(flowShareCopies)
      .where(
        and(
          eq(flowShareCopies.userId, userId),
          eq(flowShareCopies.tokenHash, identity.tokenHash),
          eq(flowShareCopies.mutationId, mutationId),
        ),
      );
    if (!receipt && !source.complete) reject(409, "Media unavailable");
    return { source, receipt };
  }
  const { source, receipt } = await db.transaction(prepare);
  if (receipt) return receipt;
  const attempts: string[] = [];
  const copies = new Map<
    string,
    {
      id: string;
      r2Key: string;
      fileSize: number;
      mimeType: string;
      width?: number;
      height?: number;
    }
  >();
  let committed = false;
  try {
    let bytes = 0;
    const quota = await checkWorkspaceStorageQuota(userId, 0);
    for (const key of source.media.keys()) {
      const id = randomUUID();
      const r2Key = `users/${userId}/media-inputs/${id}`;
      attempts.push(r2Key);
      await storage.copyObject(key, r2Key);
      const object = await storage.headObject(r2Key);
      const mimeType = object?.contentType?.split(";")[0]?.trim().toLowerCase();
      if (!object || object.size <= 0 || !mimeType || !isReviewMediaType(mimeType))
        reject(409, "Media unavailable");
      bytes += object.size;
      if (bytes + quota.currentBytes > quota.limitBytes)
        reject(402, "Workspace storage limit reached");
      const dimensions = mimeType.startsWith("image/")
        ? await readVerifiedImageDimensions(mediaCdnUrl(key))
        : undefined;
      copies.set(key, { id, r2Key, fileSize: object.size, mimeType, ...dimensions });
    }
    const result = await db.transaction(async (tx) => {
      await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("update");
      const current = await prepare(tx);
      if (current.receipt) return { created: false, value: current.receipt };
      if (JSON.stringify(source.document) !== JSON.stringify(current.source.document))
        reject(409, "Flow changed");
      if (!(await checkWorkspaceStorageQuota(userId, bytes, tx)).allowed)
        reject(402, "Workspace storage limit reached");
      const resolve = (url: string) => copies.get(mediaKeyFromUrl(url)!)!;
      const document = mapFlowMedia(source.document, (url) => mediaCdnUrl(resolve(url).r2Key));
      document.revision = 0;
      const ids = new Map([...copies.values()].map((copy) => [mediaCdnUrl(copy.r2Key), copy.id]));
      for (const node of document.nodes) {
        if (node.media) node.media.id = ids.get(node.media.url)!;
        for (const part of node.draft.promptParts ?? [])
          if (part.type === "asset") part.assetId = ids.get(part.media.url)!;
      }
      const data = createProjectSchema.safeParse({
        name: current.source.name,
        isPublic: false,
        canvasData: document,
      });
      if (!data.success) reject(409, "Invalid flow");
      const project = await createProject(userId, data.data, tx);
      const value = { projectId: project.id };
      for (const copy of copies.values()) {
        await tx.insert(mediaUploads).values({
          ...copy,
          ...value,
          userId,
          purpose: "canvas",
          filename: copy.id,
          declaredSize: copy.fileSize,
          stagingKey: `flow-copies/${copy.id}`,
          confirmedAt: new Date(),
        });
        await incrementCanvasUpload(userId, copy.fileSize, tx);
      }
      await tx.insert(flowShareCopies).values({ ...identity, ...value });
      return { created: true, value };
    });
    committed = result.created;
    return result.value;
  } finally {
    if (!committed && attempts.length) {
      const saved = await db
        .select({ id: mediaUploads.id })
        .from(mediaUploads)
        .where(inArray(mediaUploads.r2Key, attempts))
        .limit(1);
      if (!saved.length) await Promise.allSettled(attempts.map((key) => storage.delete(key)));
    }
  }
}

export const flowShareRoute = new Hono()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    await next();
  })
  .post("/link", zValidator("json", ownerInput), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    return ok(c, await db.transaction((tx) => manage(tx, session.user.id, c.req.valid("json"))));
  })
  .post(
    "/view",
    ipRateLimit("flow-view", { windowMs: 60000, maxRequests: 120 }),
    zValidator("json", access, (result) => {
      if (!result.success) missing();
    }),
    async (c) => {
      const input = c.req.valid("json");
      return ok(c, view(await db.transaction((tx) => readFlow(tx, input.projectId, input))));
    },
  )
  .get(
    "/media",
    ipRateLimit("flow-media", { windowMs: 60000, maxRequests: 600 }),
    zValidator(
      "query",
      z.strictObject({ projectId: z.guid(), media: z.string().regex(/^[a-f0-9]{64}$/) }),
      (result) => {
        if (!result.success) missing();
      },
    ),
    async (c) => {
      const input = c.req.valid("query");
      const { media } = await db.transaction((tx) => readFlow(tx, input.projectId, input));
      const key = [...media].find(([, id]) => id === input.media)?.[0];
      if (!key) return missing();
      const range = c.req.header("range");
      if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) return c.body(null, 416);
      return (await streamReviewMedia(key, range, c.req.raw.signal).catch(() => null)) ?? missing();
    },
  )
  .post(
    "/copy",
    ipRateLimit("flow-copy", { windowMs: 60000, maxRequests: 12 }),
    zValidator("json", copyInput, (result) => {
      if (!result.success) missing();
    }),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);
      return ok(c, await copyFlow(session.user.id, c.req.valid("json"), c.var.r2Service));
    },
  );
