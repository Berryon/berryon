import { zValidator } from "@hono/zod-validator";
import { ERROR_CODES, MAX_UPLOAD_SIZE } from "@repo/shared";
import { Hono } from "hono";
import { z } from "zod";
import { getSessionOrMock } from "../../lib/mock-session";
import {
  PRESIGN_LIMIT_HOUR,
  PRESIGN_LIMIT_MINUTE,
  PRESIGN_LIMIT_SECOND,
  checkRateLimit,
  getPresignRateLimitKey,
} from "../../lib/rate-limit";
import { err, errors, ok } from "../../lib/response";
import { checkWorkspaceStorageQuota, incrementCanvasUpload } from "../../lib/storage-service";
import type { IR2Service } from "../../services/types";

const MARKETING_TOOL_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
const MARKETING_TOOL_UPLOAD_PREFIX = "marketing-tools/uploads";

const marketingToolUploadSchema = z.object({
  contentType: z.enum(MARKETING_TOOL_IMAGE_TYPES),
  fileSize: z.number().int().positive().max(MAX_UPLOAD_SIZE),
  filename: z.string().min(1).max(255),
});

const marketingToolUploadConfirmSchema = z.object({
  key: z.string().min(1),
  filename: z.string().min(1).max(255),
  contentType: z.enum(MARKETING_TOOL_IMAGE_TYPES),
  fileSize: z.number().int().positive().max(MAX_UPLOAD_SIZE),
});

function extFromMime(mime: string): string {
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/webp") return "webp";
  return "png";
}

function generateMarketingToolUploadKey(userId: string, contentType: string) {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  return `users/${userId}/${MARKETING_TOOL_UPLOAD_PREFIX}/${timestamp}-${random}.${extFromMime(
    contentType,
  )}`;
}

function getCdnDomain() {
  return process.env.R2_CDN_DOMAIN || "img.berryon.art";
}

function getCdnUrl(key: string) {
  return `https://${getCdnDomain()}/${key}`;
}

function checkUploadRateLimit(userId: string) {
  const secondCheck = checkRateLimit(getPresignRateLimitKey(userId, "s"), PRESIGN_LIMIT_SECOND);
  if (secondCheck.limited) return "Upload rate limit exceeded — slow down a moment";

  const minuteCheck = checkRateLimit(getPresignRateLimitKey(userId, "m"), PRESIGN_LIMIT_MINUTE);
  if (minuteCheck.limited) return "Upload rate limit exceeded — slow down a moment";

  const hourCheck = checkRateLimit(getPresignRateLimitKey(userId, "h"), PRESIGN_LIMIT_HOUR);
  if (hourCheck.limited) return "Hourly upload limit exceeded";

  return null;
}

export function getMarketingToolUploadKeyFromUrl(value: string, userId: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || url.hostname !== getCdnDomain()) return null;

  const key = url.pathname.replace(/^\/+/, "");
  const prefix = `users/${userId}/${MARKETING_TOOL_UPLOAD_PREFIX}/`;
  return key.startsWith(prefix) ? key : null;
}

export async function validateMarketingToolImageUrl({
  r2Service,
  url,
  userId,
}: {
  r2Service: Pick<IR2Service, "headObject">;
  url: string;
  userId: string;
}) {
  if (url.trim().toLowerCase().startsWith("data:")) {
    return "Image must be uploaded before generation";
  }

  const key = getMarketingToolUploadKeyFromUrl(url, userId);
  if (!key) return "Image URL must be a Berryon marketing upload URL";

  const head = await r2Service.headObject(key);
  if (!head) return "Uploaded image was not found in storage";
  if (head.size > MAX_UPLOAD_SIZE) {
    return `Uploaded image exceeds limit (${Math.round(MAX_UPLOAD_SIZE / 1024 / 1024)}MB)`;
  }

  return null;
}

export const marketingToolUploadRoute = new Hono()
  .post("/", zValidator("json", marketingToolUploadSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const r2Service = c.var.r2Service;
    if (!r2Service.isConfigured()) {
      return errors.serviceUnavailable(c, "Marketing tool upload storage is not configured");
    }

    const data = c.req.valid("json");
    const rateLimitError = checkUploadRateLimit(session.user.id);
    if (rateLimitError) {
      console.warn("[Marketing Tool Upload] rate_limited", {
        fileSize: data.fileSize,
        userId: session.user.id,
      });
      return errors.tooManyRequests(c, rateLimitError);
    }

    const quota = await checkWorkspaceStorageQuota(session.user.id, data.fileSize);
    if (!quota.allowed) {
      console.warn("[Marketing Tool Upload] quota_exceeded", {
        currentBytes: quota.currentBytes,
        fileSize: data.fileSize,
        limitBytes: quota.limitBytes,
        userId: session.user.id,
      });
      return err(c, 402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
    }

    const key = generateMarketingToolUploadKey(session.user.id, data.contentType);
    const result = await r2Service.generatePresignedUploadUrl(
      key,
      data.contentType,
      undefined,
      data.fileSize,
    );

    console.info("[Marketing Tool Upload] presigned", {
      contentType: data.contentType,
      fileSize: data.fileSize,
      key,
      userId: session.user.id,
    });

    return ok(c, {
      uploadUrl: result.uploadUrl,
      cdnUrl: result.cdnUrl,
      key: result.key,
      expiresIn: result.expiresIn,
    });
  })
  .post("/confirm", zValidator("json", marketingToolUploadConfirmSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const data = c.req.valid("json");
    const prefix = `users/${session.user.id}/${MARKETING_TOOL_UPLOAD_PREFIX}/`;
    if (!data.key.startsWith(prefix)) {
      return errors.forbidden(c, "Invalid marketing upload key");
    }

    const r2Service = c.var.r2Service;
    const head = await r2Service.headObject(data.key);
    if (!head) return errors.badRequest(c, "Uploaded object not found in storage");

    if (head.size > data.fileSize) {
      try {
        await r2Service.delete(data.key);
      } catch (deleteErr) {
        console.error("[Marketing Tool Upload] Failed to delete oversize object:", deleteErr);
      }
      console.warn("[Marketing Tool Upload] size_mismatch", {
        actualSize: head.size,
        declaredSize: data.fileSize,
        key: data.key,
        userId: session.user.id,
      });
      return err(
        c,
        400,
        "Uploaded file size does not match declared size",
        ERROR_CODES.UPLOAD_SIZE_MISMATCH,
      );
    }

    await incrementCanvasUpload(session.user.id, head.size);

    console.info("[Marketing Tool Upload] confirmed", {
      actualSize: head.size,
      key: data.key,
      userId: session.user.id,
    });

    return ok(c, {
      cdnUrl: getCdnUrl(data.key),
      key: data.key,
      fileSize: head.size,
    });
  });
