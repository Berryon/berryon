import { zValidator } from "@hono/zod-validator";
import { getBrandBriefSchema, saveBrandBriefSchema } from "@repo/shared";
import { Hono } from "hono";
import { readBrandBrief, writeBrandBrief } from "../lib/brand-brief-store";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { verifyProjectAccess } from "./ai-images/helpers";

const brandBriefsRoute = new Hono()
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
      await writeBrandBrief(projectId, brief);
      return ok(c, { exists: true, brief });
    } catch {
      return errors.internal(c, "Failed to save brand brief");
    }
  });

export default brandBriefsRoute;
