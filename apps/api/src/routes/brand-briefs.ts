import { zValidator } from "@hono/zod-validator";
import { brandBriefSchema, getBrandBriefSchema, saveBrandBriefSchema } from "@repo/shared";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { verifyProjectAccess } from "./ai-images/helpers";

const __dirname = dirname(fileURLToPath(import.meta.url));
const BRAND_BRIEF_STORAGE_DIR = resolve(__dirname, "../../.local/brand-briefs");

function getBrandBriefPath(projectId: string) {
  return resolve(BRAND_BRIEF_STORAGE_DIR, `${projectId}.json`);
}

async function readBrandBrief(projectId: string) {
  try {
    const raw = await readFile(getBrandBriefPath(projectId), "utf8");
    return brandBriefSchema.parse(JSON.parse(raw));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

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
      await mkdir(BRAND_BRIEF_STORAGE_DIR, { recursive: true });
      await writeFile(getBrandBriefPath(projectId), `${JSON.stringify(brief, null, 2)}\n`, "utf8");
      return ok(c, { exists: true, brief });
    } catch {
      return errors.internal(c, "Failed to save brand brief");
    }
  });

export default brandBriefsRoute;
