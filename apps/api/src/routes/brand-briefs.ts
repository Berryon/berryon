import { zValidator } from "@hono/zod-validator";
import {
  bindBrandKitSchema,
  createBrandKitSchema,
  deleteBrandKitSchema,
  ERROR_CODES,
  getBrandBriefSchema,
  getBrandKitSchema,
  listBrandKitsSchema,
  parseBrandManualSchema,
  saveBrandBriefSchema,
  unbindBrandKitSchema,
  updateBrandKitSchema,
} from "@repo/shared";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { chargeBrandManualExtraction, isAgentRunBalanceBlocked } from "../lib/agent-run-billing";
import {
  BrandKitNotFoundError,
  bindBrandKit,
  createBrandKit,
  deleteBrandKit,
  listBrandKits,
  readBrandBrief,
  readBrandKit,
  unbindBrandKit,
  updateBrandKit,
  writeBrandBrief,
} from "../lib/brand-brief-store";
import { MAX_BRAND_MANUAL_BYTES, parseBrandManualBytes } from "../lib/brand-kit-pdf-parser";
import { getByokOverridesForUser } from "../lib/byok-store";
import { desktopModelError } from "../lib/desktop-cloud-client";
import { getSessionOrMock } from "../lib/mock-session";
import { checkRateLimit } from "../lib/rate-limit";
import { err, errors, ok } from "../lib/response";
import { verifyProjectAccess } from "./ai-images/helpers";

const BRAND_MANUAL_BODY_BYTES = MAX_BRAND_MANUAL_BYTES + 64 * 1024;
const BRAND_MANUAL_PARSE_LIMIT = {
  windowMs: 60 * 60 * 1000,
  maxRequests: 5,
};

const brandBriefsRoute = new Hono()
  .post("/list", zValidator("json", listBrandKitsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    return ok(c, { brandKits: await listBrandKits(session.user.id) });
  })
  .post("/get-kit", zValidator("json", getBrandKitSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    try {
      const brandKit = await readBrandKit(c.req.valid("json").brandKitId, session.user.id);
      return ok(c, { brandKit });
    } catch (readError) {
      if (readError instanceof BrandKitNotFoundError) {
        return errors.notFound(c, readError.message);
      }
      return errors.internal(c, "Failed to read Brand Kit");
    }
  })
  .post("/create-kit", zValidator("json", createBrandKitSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    try {
      const brandKit = await createBrandKit(c.req.valid("json").content, session.user.id);
      return ok(c, { brandKit });
    } catch {
      return errors.internal(c, "Failed to create Brand Kit");
    }
  })
  .post("/update-kit", zValidator("json", updateBrandKitSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { brandKitId, content } = c.req.valid("json");
    try {
      return ok(c, { brandKit: await updateBrandKit(brandKitId, content, session.user.id) });
    } catch (updateError) {
      if (updateError instanceof BrandKitNotFoundError) {
        return errors.notFound(c, updateError.message);
      }
      return errors.internal(c, "Failed to update Brand Kit");
    }
  })
  .post("/bind-project", zValidator("json", bindBrandKitSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { projectId, brandKitId } = c.req.valid("json");
    const { error } = await verifyProjectAccess(c, projectId, session.user.id);
    if (error) return error;

    try {
      const brief = await bindBrandKit(projectId, brandKitId, session.user.id);
      return ok(c, { exists: true, brief });
    } catch (bindError) {
      if (bindError instanceof BrandKitNotFoundError) {
        return errors.notFound(c, bindError.message);
      }
      return errors.internal(c, "Failed to bind Brand Kit");
    }
  })
  .post("/unbind-project", zValidator("json", unbindBrandKitSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { projectId } = c.req.valid("json");
    const { error } = await verifyProjectAccess(c, projectId, session.user.id);
    if (error) return error;

    try {
      await unbindBrandKit(projectId, session.user.id);
      return ok(c, { unbound: true });
    } catch {
      return errors.internal(c, "Failed to unbind Brand Kit");
    }
  })
  .post("/delete-kit", zValidator("json", deleteBrandKitSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    try {
      const projectCount = await deleteBrandKit(c.req.valid("json").brandKitId, session.user.id);
      return ok(c, { deleted: true as const, projectCount });
    } catch (deleteError) {
      if (deleteError instanceof BrandKitNotFoundError) {
        return errors.notFound(c, deleteError.message);
      }
      return errors.internal(c, "Failed to delete Brand Kit");
    }
  })
  .post("/get", zValidator("json", getBrandBriefSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { projectId } = c.req.valid("json");
    const { error } = await verifyProjectAccess(c, projectId, session.user.id);
    if (error) return error;

    try {
      const brief = await readBrandBrief(projectId);
      return ok(c, { exists: brief !== null, brief });
    } catch {
      return errors.internal(c, "Failed to read brand brief");
    }
  })
  .post(
    "/parse-manual",
    bodyLimit({
      maxSize: BRAND_MANUAL_BODY_BYTES,
      onError: (c) => err(c, 413, "PDF exceeds the 50 MiB limit", "PAYLOAD_TOO_LARGE"),
    }),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);

      const limit = checkRateLimit(`brand-manual:${session.user.id}`, BRAND_MANUAL_PARSE_LIMIT);
      if (limit.limited) {
        c.header("Retry-After", Math.ceil(limit.resetMs / 1000).toString());
        return errors.tooManyRequests(c, "Brand manual parsing rate limit exceeded");
      }

      let rawForm: FormData;
      try {
        rawForm = await c.req.formData();
      } catch {
        return errors.badRequest(c, "Invalid multipart form");
      }
      const parsed = parseBrandManualSchema.safeParse({
        projectId: rawForm.get("projectId") || undefined,
        locale: rawForm.get("locale") || undefined,
        file: rawForm.get("file"),
      });
      if (!parsed.success) {
        return errors.badRequest(c, "Invalid form data", parsed.error.issues);
      }

      const { projectId, locale = "zh-CN", file } = parsed.data;
      if (projectId) {
        const { error } = await verifyProjectAccess(c, projectId, session.user.id);
        if (error) return error;
      }

      if (!(file instanceof File)) return errors.badRequest(c, "PDF file is required");
      if (await isAgentRunBalanceBlocked(session.user.id)) {
        return err(c, 402, "Insufficient balance", ERROR_CODES.INSUFFICIENT_BALANCE);
      }
      if (file.size > MAX_BRAND_MANUAL_BYTES) {
        return errors.badRequest(c, "PDF exceeds the 50 MiB limit");
      }

      try {
        // ponytail: synchronous for the private-beta smoke; move to a durable job before public use.
        // The extraction model call is billed as soon as it returns, even if parsing then fails.
        // PaddleOCR is not billed: it has no authoritative public list price.
        const result = await parseBrandManualBytes(
          new Uint8Array(await file.arrayBuffer()),
          locale,
          async (identity, usage) => {
            try {
              await chargeBrandManualExtraction({
                userId: session.user.id,
                identity,
                usage,
                projectId,
              });
            } catch (chargeError) {
              console.error("[Brand Kit] Could not charge the extraction", chargeError);
            }
          },
          await getByokOverridesForUser(session.user.id),
        );
        return ok(c, result);
      } catch (parseError) {
        const cloudFailure = desktopModelError(parseError);
        if (cloudFailure)
          return err(c, cloudFailure.status, cloudFailure.message, cloudFailure.code);
        if (parseError instanceof Error && parseError.message === "Input is not a PDF") {
          return errors.badRequest(c, parseError.message);
        }
        console.error("[Brand Kit] PDF parsing failed", parseError);
        return errors.internal(c, "Failed to parse brand manual");
      }
    },
  )
  .post("/save", zValidator("json", saveBrandBriefSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { projectId, brief } = c.req.valid("json");
    if (brief.projectId !== projectId) {
      return errors.badRequest(c, "Brand brief projectId mismatch");
    }

    const { error } = await verifyProjectAccess(c, projectId, session.user.id);
    if (error) return error;

    try {
      const savedBrief = await writeBrandBrief(projectId, session.user.id, brief);
      return ok(c, { exists: true, brief: savedBrief });
    } catch (saveError) {
      if (saveError instanceof BrandKitNotFoundError) {
        return errors.notFound(c, saveError.message);
      }
      return errors.internal(c, "Failed to save brand brief");
    }
  });

export default brandBriefsRoute;
