import { randomUUID } from "node:crypto";
import {
  BERRYON_ACCOUNT_LIMITS,
  MAX_UPLOAD_SIZE,
  magi2ReferenceMediaByteLimit,
  referenceMediaMatchesDeclaredType,
} from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import sharp, { type Metadata } from "sharp";
import { db } from "../db";
import { aiImages, mediaUploads, user, userStorageUsage } from "../db/schema";
import type { IR2Service } from "../services/types";
import { isDesktopMode } from "./desktop-security";
import { incrementCanvasUpload } from "./storage-service";
import { deleteRelayObject, presignRelay, readRelayBytes } from "./upload-relay";

export class MediaUploadError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 402 = 400,
  ) {
    super(message);
  }
}

const imageTypes: Record<string, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};
export async function inspectUploadedImage(bytes: Buffer) {
  if (!bytes.length || bytes.length > MAX_UPLOAD_SIZE)
    throw new MediaUploadError("Image exceeds upload size limit");
  let metadata: Metadata;
  try {
    metadata = await sharp(bytes, { limitInputPixels: 100_000_000 }).metadata();
  } catch {
    throw new MediaUploadError("Uploaded file is not a supported image");
  }
  const mimeType = imageTypes[metadata.format ?? ""];
  if (!mimeType || !metadata.width || !metadata.height)
    throw new MediaUploadError("Uploaded file is not a supported image");
  const rotated = [5, 6, 7, 8].includes(metadata.orientation ?? 1);
  return {
    width: rotated ? metadata.height : metadata.width,
    height: rotated ? metadata.width : metadata.height,
    fileSize: bytes.length,
    mimeType,
  };
}

import { mediaCdnUrl } from "./media-url";

export { mediaCdnUrl };

export async function createMediaUpload(
  input: {
    userId: string;
    projectId?: string;
    purpose: "canvas" | "mask" | "marketing";
    filename: string;
    contentType: string;
    fileSize: number;
  },
  r2: IR2Service,
  headers: Headers = new Headers(),
) {
  const id = randomUUID();
  const extension =
    input.contentType === "image/jpeg" || input.contentType === "image/jpg"
      ? "jpg"
      : input.contentType.split("/")[1];
  let r2Key = `users/${input.userId}/media-inputs/${id}.${extension}`;
  if (input.purpose === "canvas") r2Key = `projects/${input.projectId}/images/${id}.${extension}`;
  if (input.purpose === "marketing")
    r2Key = `users/${input.userId}/marketing-tools/uploads/${id}.${extension}`;
  const stagingKey = `generation-staging/uploads/${id}.${extension}`;
  await db.insert(mediaUploads).values({
    id,
    userId: input.userId,
    projectId: input.projectId,
    purpose: input.purpose,
    r2Key,
    stagingKey,
    filename: input.filename,
    mimeType: input.contentType,
    declaredSize: input.fileSize,
  });
  const signed = await r2.generatePresignedUploadUrl(
    stagingKey,
    input.contentType,
    undefined,
    input.fileSize,
  );
  return {
    ...signed,
    key: r2Key,
    cdnUrl: mediaCdnUrl(r2Key),
    ...(await presignRelay(
      headers,
      stagingKey,
      input.contentType,
      input.fileSize,
      signed.expiresIn,
    )),
  };
}

type Upload = typeof mediaUploads.$inferSelect;
function confirmedUpload(row: Upload) {
  const image = row.mimeType.startsWith("image/");
  if (!row.fileSize || (image && (!row.width || !row.height)))
    throw new MediaUploadError("Upload metadata is incomplete");
  return {
    id: row.id,
    key: row.r2Key,
    cdnUrl: mediaCdnUrl(row.r2Key),
    r2Url: mediaCdnUrl(row.r2Key),
    width: row.width ?? 0,
    height: row.height ?? 0,
    fileSize: row.fileSize,
    mimeType: row.mimeType,
    originalFileName: row.filename,
  };
}

export async function confirmMediaUpload(
  input: {
    userId: string;
    key: string;
    purpose: Upload["purpose"];
    projectId?: string;
  },
  r2: IR2Service,
) {
  const [upload] = await db.select().from(mediaUploads).where(eq(mediaUploads.r2Key, input.key));
  if (
    !upload ||
    upload.userId !== input.userId ||
    upload.purpose !== input.purpose ||
    (upload.projectId ?? undefined) !== input.projectId
  )
    throw new MediaUploadError("Invalid upload resource", 403);
  if (upload.confirmedAt) return confirmedUpload(upload);
  if (Date.now() - upload.createdAt.getTime() > 24 * 60 * 60 * 1000)
    throw new MediaUploadError("Upload expired; please upload again");

  // The browser can overwrite only staging. The first validated write fixes the final bytes.
  const referenceMediaLimit = magi2ReferenceMediaByteLimit(upload.mimeType);
  const byteLimit = referenceMediaLimit ?? MAX_UPLOAD_SIZE;
  let fromRelay = false;
  let object = await r2.headObject(upload.r2Key);
  if (!object) {
    const staged = await r2.headObject(upload.stagingKey);
    const limit = Math.min(upload.declaredSize, byteLimit);
    fromRelay = !staged;
    const bytes = !staged
      ? await readRelayBytes(upload.stagingKey, limit)
      : staged.size > 0 && staged.size <= limit
        ? await r2.readBytes(upload.stagingKey, limit)
        : null;
    if (!bytes)
      throw new MediaUploadError("Uploaded object is missing or exceeds the declared size");
    if (referenceMediaLimit) {
      if (!referenceMediaMatchesDeclaredType(bytes, upload.mimeType))
        throw new MediaUploadError("Uploaded media format does not match upload type");
      const meta = { "upload-version": "1", "mime-type": upload.mimeType };
      await r2.upload({
        key: upload.r2Key,
        data: bytes,
        contentType: upload.mimeType,
        onlyIfAbsent: true,
        metadata: meta,
      });
      object = { size: bytes.length, metadata: meta };
    } else {
      const metadata = await inspectUploadedImage(bytes);
      const expectedType = upload.mimeType === "image/jpg" ? "image/jpeg" : upload.mimeType;
      if (metadata.mimeType !== expectedType)
        throw new MediaUploadError("Uploaded image format does not match upload type");
      const meta = {
        "upload-version": "1",
        width: String(metadata.width),
        height: String(metadata.height),
        "mime-type": metadata.mimeType,
      };
      await r2.upload({
        key: upload.r2Key,
        data: bytes,
        contentType: metadata.mimeType,
        onlyIfAbsent: true,
        metadata: meta,
      });
      object = { size: bytes.length, metadata: meta };
    }
  }
  const metadata = object?.metadata;
  const width = Number(metadata?.width);
  const height = Number(metadata?.height);
  const visual = !referenceMediaLimit;
  if (
    metadata?.["upload-version"] !== "1" ||
    (visual &&
      (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0)) ||
    !object?.size ||
    object.size > upload.declaredSize
  )
    throw new MediaUploadError("Upload validation is incomplete");
  const fileSize = object.size;
  const mimeType = metadata["mime-type"]!;
  const saved = await db.transaction(async (tx) => {
    // A per-user short transaction serializes quota/accounting, with no network work under this lock.
    const [account] = await tx.select().from(user).where(eq(user.id, input.userId)).for("update");
    const [current] = await tx
      .select()
      .from(mediaUploads)
      .where(eq(mediaUploads.id, upload.id))
      .for("update");
    if (current?.confirmedAt) return current;
    if (!account || !current) throw new MediaUploadError("Upload owner is unavailable", 403);
    const [usage] = await tx
      .select()
      .from(userStorageUsage)
      .where(eq(userStorageUsage.userId, input.userId));
    if (
      !isDesktopMode() &&
      (usage?.totalBytes ?? 0) + (usage?.canvasUploadBytes ?? 0) + fileSize >
        BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes
    ) {
      throw new MediaUploadError("Workspace storage limit reached", 402);
    }
    if (upload.purpose === "canvas")
      await tx.insert(aiImages).values({
        id: upload.id,
        projectId: upload.projectId,
        userId: upload.userId,
        source: "upload",
        originalFileName: upload.filename,
        r2Key: upload.r2Key,
        r2Url: mediaCdnUrl(upload.r2Key),
        width,
        height,
        fileSize,
        mimeType,
        status: "completed",
        costMicroUsd: 0,
      });
    const [row] = await tx
      .update(mediaUploads)
      .set({
        width: visual ? width : null,
        height: visual ? height : null,
        fileSize,
        mimeType,
        confirmedAt: new Date(),
      })
      .where(and(eq(mediaUploads.id, upload.id), sql`${mediaUploads.confirmedAt} IS NULL`))
      .returning();
    await incrementCanvasUpload(input.userId, fileSize, tx);
    return row!;
  });
  // Staging is disposable after confirmation; its lifecycle also covers interrupted cleanup.
  if (fromRelay) await deleteRelayObject(upload.stagingKey);
  else await r2.delete(upload.stagingKey).catch(() => undefined);
  return confirmedUpload(saved);
}
