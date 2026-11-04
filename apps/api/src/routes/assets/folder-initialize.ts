import { zValidator } from "@hono/zod-validator";
import { initializeFoldersSchema } from "@repo/shared";
import { and, asc, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { assetFolders, user } from "../../db/schema";
import { resolveLibraryScope } from "../../lib/library-scope";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";

export const folderInitializeRoute = new Hono().post(
  "/initialize",
  zValidator("json", initializeFoldersSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { teamId } = c.req.valid("json");
    const scope = await resolveLibraryScope(session.user.id, teamId);
    if (!scope) return errors.notFound(c, "Team not found");

    // Team libraries start empty; the Team tab offers an explicit "create folder" affordance
    // instead of seeding a personal-style "Others" folder into a shared workspace.
    if (scope.kind === "team") {
      const folders = await getDb()
        .select()
        .from(assetFolders)
        .where(eq(assetFolders.teamId, scope.teamId))
        .orderBy(asc(assetFolders.sortOrder), asc(assetFolders.name));
      return ok(c, folders);
    }

    return getDb().transaction(async (tx) => {
      const [owner] = await tx
        .select({ id: user.id, assetLibraryInitializedAt: user.assetLibraryInitializedAt })
        .from(user)
        .where(eq(user.id, session.user.id))
        .for("update");
      if (!owner) return errors.notFound(c, "Folder owner not found");

      if (owner.assetLibraryInitializedAt === null) {
        await tx.insert(assetFolders).values({ userId: owner.id, name: "Others" });
        await tx
          .update(user)
          .set({ assetLibraryInitializedAt: new Date() })
          .where(eq(user.id, owner.id));
      }

      const folders = await tx
        .select()
        .from(assetFolders)
        .where(and(eq(assetFolders.userId, owner.id), isNull(assetFolders.teamId)))
        .orderBy(asc(assetFolders.sortOrder), asc(assetFolders.name));
      return ok(c, folders);
    });
  },
);
