import { zValidator } from "@hono/zod-validator";
import {
  ERROR_CODES,
  isMediaCdnHost,
  MAX_UPLOAD_SIZE,
  marketingReferenceMediaUploadConfirmSchema,
  marketingReferenceMediaUploadSchema,
  marketingToolUploadConfirmSchema,
  marketingToolUploadSchema,
  mediaKeyFromUrl,
} from "@repo/shared";
import { Hono } from "hono";
import { assertMediaResourceAccess } from "../../lib/media-resource-access";
import {
  confirmMediaUpload,
  createMediaUpload,
  MediaUploadError,
} from "../../lib/media-upload-service";
import { mediaCdnUrl } from "../../lib/media-url";
import { getSessionOrMock } from "../../lib/mock-session";
import {
  checkRateLimit,
  getPresignRateLimitKey,
  PRESIGN_LIMIT_HOUR,
  PRESIGN_LIMIT_MINUTE,
  PRESIGN_LIMIT_SECOND,
} from "../../lib/rate-limit";
import { err, errors, ok } from "../../lib/response";
import { isSelfHostMode } from "../../lib/self-host-mode";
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
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  // Uploads keep their prefix check; the host check accepts every Berryon media alias so a
  // reference uploaded before a canonical-host switch still validates.
  const ownHttpStorage =
    isSelfHostMode() &&
    url.protocol === "http:" &&
    url.origin === new URL(mediaCdnUrl("object")).origin;
  if (!ownHttpStorage && (url.protocol !== "https:" || !isMediaCdnHost(url.hostname))) return null;

  const key = ownHttpStorage ? mediaKeyFromUrl(value) : url.pathname.replace(/^\/+/, "");
  if (!key) return null;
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

  try {
    await assertMediaResourceAccess(userId, [url]);
  } catch {
    return "Image must be confirmed before generation";
  }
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

    return ok(
      c,
      await createMediaUpload(
        { ...data, userId: session.user.id, purpose: "marketing" },
        r2Service,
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
