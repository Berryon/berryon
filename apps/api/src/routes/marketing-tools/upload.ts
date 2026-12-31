import { zValidator } from "@hono/zod-validator";
import {
  ALLOWED_IMAGE_TYPES,
  ERROR_CODES,
  MAX_UPLOAD_SIZE,
  marketingReferenceMediaUploadConfirmSchema,
  marketingReferenceMediaUploadSchema,
  marketingToolUploadConfirmSchema,
  marketingToolUploadSchema,
} from "@repo/shared";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../../db";
import { aiImages, assets, mediaUploads } from "../../db/schema";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { assertMediaResourceAccess } from "../../lib/media-resource-access";
import {
  confirmMediaUpload,
  createMediaUpload,
  MediaUploadError,
} from "../../lib/media-upload-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { ownMediaKeyFromUrl } from "../../lib/own-media-url";
import { publicResources } from "../../lib/public-media-by-key";
import {
  checkRateLimit,
  getPresignRateLimitKey,
  PRESIGN_LIMIT_HOUR,
  PRESIGN_LIMIT_MINUTE,
  PRESIGN_LIMIT_SECOND,
} from "../../lib/rate-limit";
import { err, errors, ok } from "../../lib/response";
import { checkWorkspaceStorageQuota } from "../../lib/storage-service";
import type { IR2Service } from "../../services/types";

const MARKETING_TOOL_UPLOAD_PREFIX = "marketing-tools/uploads";

function checkUploadRateLimit(userId: string) {
  const secondCheck = checkRateLimit(getPresignRateLimitKey(userId, "s"), PRESIGN_LIMIT_SECOND);
  if (secondCheck.limited) return "Upload rate limit exceeded. Wait a moment and try again.";

  const minuteCheck = checkRateLimit(getPresignRateLimitKey(userId, "m"), PRESIGN_LIMIT_MINUTE);
  if (minuteCheck.limited) return "Upload rate limit exceeded. Wait a moment and try again.";

  const hourCheck = checkRateLimit(getPresignRateLimitKey(userId, "h"), PRESIGN_LIMIT_HOUR);
  if (hourCheck.limited) return "Hourly upload limit exceeded";

  return null;
}

export function getMarketingToolUploadKeyFromUrl(value: string, userId: string) {
  const key = ownMediaKeyFromUrl(value);
  return key?.startsWith(`users/${userId}/${MARKETING_TOOL_UPLOAD_PREFIX}/`) ? key : null;
}

const unconfirmedImage = "Image must be confirmed before generation";
const invalidImage = "Reference must be an image resource";
const oversizedImage = `Uploaded image exceeds limit (${Math.round(MAX_UPLOAD_SIZE / 1024 / 1024)}MB)`;

function isImageMime(value: string | null) {
  const mime = value?.split(";")[0]?.trim().toLowerCase();
  return ALLOWED_IMAGE_TYPES.some((type) => type === mime);
}

type ReferenceValidation = {
  r2Service: Pick<IR2Service, "headObject">;
  userId: string;
};

export async function validateMarketingToolImageUrl({
  url,
  ...input
}: ReferenceValidation & { url: string }) {
  return validateMarketingToolUrls({ ...input, urls: [url] });
}

export async function validateMarketingToolUrls({
  r2Service,
  urls,
  userId,
}: ReferenceValidation & { urls: readonly string[] | undefined }) {
  if (!urls?.length) return null;
  const uploads = new Set<string>();
  const stored = new Set<string>();
  for (const url of urls) {
    if (url.trim().toLowerCase().startsWith("data:"))
      return "Image must be uploaded before generation";
    const upload = getMarketingToolUploadKeyFromUrl(url, userId);
    if (upload) {
      uploads.add(upload);
      continue;
    }
    const key = ownMediaKeyFromUrl(url);
    if (!key) return "Image URL must be a valid Berryon media resource";
    const official = publicResources.get(key);
    if (official) {
      if (!official.contentType.startsWith("image/")) return invalidImage;
      continue;
    }
    stored.add(key);
  }
  try {
    await assertMediaResourceAccess(userId, urls);
  } catch (error) {
    if (error instanceof GenerationTaskSubmissionError && error.status < 500)
      return unconfirmedImage;
    throw error;
  }

  if (stored.size) {
    const keys = [...stored];
    const rows = await db
      .select({ key: assets.r2Key, mimeType: assets.mimeType })
      .from(assets)
      .where(and(eq(assets.userId, userId), eq(assets.type, "image"), inArray(assets.r2Key, keys)))
      .unionAll(
        db
          .select({ key: aiImages.r2Key, mimeType: aiImages.mimeType })
          .from(aiImages)
          .where(
            and(
              eq(aiImages.userId, userId),
              eq(aiImages.status, "completed"),
              eq(aiImages.mediaType, "image"),
              inArray(aiImages.r2Key, keys),
            ),
          ),
      );
    for (const row of rows) {
      if (!isImageMime(row.mimeType)) return invalidImage;
      if (row.key) stored.delete(row.key);
    }
    if (stored.size) return unconfirmedImage;
  }

  if (uploads.size) {
    const rows = await db
      .select({ key: mediaUploads.r2Key, mimeType: mediaUploads.mimeType })
      .from(mediaUploads)
      .where(
        and(
          eq(mediaUploads.userId, userId),
          isNotNull(mediaUploads.confirmedAt),
          inArray(mediaUploads.r2Key, [...uploads]),
        ),
      );
    if (rows.length !== uploads.size) return unconfirmedImage;
    for (const { key, mimeType } of rows) {
      if (!isImageMime(mimeType)) return invalidImage;
      const head = await r2Service.headObject(key);
      if (!head) return "Uploaded image was not found in storage";
      if (head.size > MAX_UPLOAD_SIZE) return oversizedImage;
      const mime = head.metadata?.["mime-type"] ?? head.contentType;
      if (mime && !isImageMime(mime)) return invalidImage;
    }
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

    return ok(
      c,
      await createMediaUpload(
        { ...data, userId: session.user.id, purpose: "marketing" },
        r2Service,
        c.req.raw.headers,
      ),
    );
  })
  .post("/confirm", zValidator("json", marketingToolUploadConfirmSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    try {
      return ok(
        c,
        await confirmMediaUpload(
          { key: c.req.valid("json").key, userId: session.user.id, purpose: "marketing" },
          c.var.r2Service,
        ),
      );
    } catch (error) {
      if (!(error instanceof MediaUploadError)) throw error;
      return err(
        c,
        error.status,
        error.message,
        error.status === 402 ? ERROR_CODES.INSUFFICIENT_STORAGE : ERROR_CODES.VALIDATION_ERROR,
      );
    }
  })
  .post("/reference", zValidator("json", marketingReferenceMediaUploadSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const r2Service = c.var.r2Service;
    if (!r2Service.isConfigured()) {
      return errors.serviceUnavailable(c, "Marketing tool upload storage is not configured");
    }
    const data = c.req.valid("json");
    const rateLimitError = checkUploadRateLimit(session.user.id);
    if (rateLimitError) return errors.tooManyRequests(c, rateLimitError);
    const quota = await checkWorkspaceStorageQuota(session.user.id, data.fileSize);
    if (!quota.allowed) {
      return err(c, 402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
    }
    return ok(
      c,
      await createMediaUpload(
        { ...data, userId: session.user.id, purpose: "marketing" },
        r2Service,
        c.req.raw.headers,
      ),
    );
  })
  .post(
    "/reference/confirm",
    zValidator("json", marketingReferenceMediaUploadConfirmSchema),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);
      try {
        return ok(
          c,
          await confirmMediaUpload(
            { key: c.req.valid("json").key, userId: session.user.id, purpose: "marketing" },
            c.var.r2Service,
          ),
        );
      } catch (error) {
        if (!(error instanceof MediaUploadError)) throw error;
        return err(
          c,
          error.status,
          error.message,
          error.status === 402 ? ERROR_CODES.INSUFFICIENT_STORAGE : ERROR_CODES.VALIDATION_ERROR,
        );
      }
    },
  );
