import { zValidator } from "@hono/zod-validator";
import type { TeamRole } from "@repo/shared";
import {
  addTeamMemberSchema,
  createTeamSchema,
  deleteTeamSchema,
  listTeamMembersSchema,
  listTeamsSchema,
  removeTeamMemberSchema,
  TEAM_MAX_MEMBERS,
  TEAM_MAX_OWNED,
  type TeamMemberSummary,
  type TeamSummary,
} from "@repo/shared";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import { assets, teamMembers, teams, user } from "../db/schema";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { decrementAssetStorageUsage, isMeteredAssetType } from "../lib/storage-service";

type TeamRow = typeof teams.$inferSelect;

function toTeamSummary(row: TeamRow, role: TeamRole, memberCount: number): TeamSummary {
  return {
    id: row.id,
    name: row.name,
    ownerUserId: row.ownerUserId,
    role,
    memberCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function findMembership(teamId: string, userId: string) {
  const [member] = await db
    .select({ teamId: teamMembers.teamId, role: teamMembers.role })
    .from(teamMembers)
    .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)))
    .limit(1);
  return member ?? null;
}

export const teamsRoute = new Hono()
  /**
   * POST /teams/list
   * Teams the caller belongs to, newest activity first, with the caller's role and member count.
   */
  .post("/list", zValidator("json", listTeamsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const rows = await db
      .select({ team: teams, role: teamMembers.role })
      .from(teamMembers)
      .innerJoin(teams, eq(teamMembers.teamId, teams.id))
      .where(eq(teamMembers.userId, session.user.id))
      .orderBy(desc(teams.updatedAt));

    const ids = rows.map((row) => row.team.id);
    const counts = ids.length
      ? await db
          .select({ teamId: teamMembers.teamId, memberCount: count() })
          .from(teamMembers)
          .where(inArray(teamMembers.teamId, ids))
          .groupBy(teamMembers.teamId)
      : [];
    const countByTeam = new Map(counts.map((row) => [row.teamId, Number(row.memberCount)]));

    return ok(c, {
      items: rows.map((row) =>
        toTeamSummary(row.team, row.role, countByTeam.get(row.team.id) ?? 1),
      ),
    });
  })
  /**
   * POST /teams/create
   * Create a team; the caller becomes its owner and first member.
   */
  .post("/create", zValidator("json", createTeamSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { name } = c.req.valid("json");
    const [owned] = await db
      .select({ ownedCount: count() })
      .from(teams)
      .where(eq(teams.ownerUserId, session.user.id));
    if (Number(owned?.ownedCount ?? 0) >= TEAM_MAX_OWNED) {
      return errors.conflict(c, "Team limit reached");
    }

    const created = await db.transaction(async (tx) => {
      const [team] = await tx
        .insert(teams)
        .values({ name, ownerUserId: session.user.id })
        .returning();
      if (!team) return null;
      await tx.insert(teamMembers).values({
        teamId: team.id,
        userId: session.user.id,
        role: "owner",
      });
      return team;
    });
    if (!created) return errors.internal(c);

    return ok(c, toTeamSummary(created, "owner", 1));
  })
  /**
   * POST /teams/members/list
   * Readable by every team member.
   */
  .post("/members/list", zValidator("json", listTeamMembersSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { teamId } = c.req.valid("json");
    const membership = await findMembership(teamId, session.user.id);
    if (!membership) return errors.notFound(c, "Team not found");

    const rows = await db
      .select({
        userId: teamMembers.userId,
        name: user.name,
        email: user.email,
        role: teamMembers.role,
        createdAt: teamMembers.createdAt,
      })
      .from(teamMembers)
      .innerJoin(user, eq(teamMembers.userId, user.id))
      .where(eq(teamMembers.teamId, teamId))
      .orderBy(asc(teamMembers.role), asc(teamMembers.createdAt));

    const items: TeamMemberSummary[] = rows.map((row) => ({
      userId: row.userId,
      name: row.name,
      email: row.email,
      role: row.role,
      createdAt: row.createdAt.toISOString(),
    }));
    return ok(c, { items, role: membership.role });
  })
  /**
   * POST /teams/members/add
   * Owner-only invite by email. Editors/viewers cannot manage membership.
   */
  .post("/members/add", zValidator("json", addTeamMemberSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { teamId, email, role } = c.req.valid("json");
    const membership = await findMembership(teamId, session.user.id);
    if (!membership) return errors.notFound(c, "Team not found");
    if (membership.role !== "owner") return errors.forbidden(c, "Only the team owner can invite");

    const [memberCountRow] = await db
      .select({ total: count() })
      .from(teamMembers)
      .where(eq(teamMembers.teamId, teamId));
    if (Number(memberCountRow?.total ?? 0) >= TEAM_MAX_MEMBERS) {
      return errors.conflict(c, "Team member limit reached");
    }

    const normalized = email.trim().toLowerCase();
    const [target] = await db
      .select({ id: user.id, name: user.name, email: user.email })
      .from(user)
      .where(and(eq(user.email, normalized), eq(user.emailVerified, true)))
      .limit(1);
    if (!target) return errors.notFound(c, "User not found");

    const existing = await findMembership(teamId, target.id);
    if (existing) return errors.conflict(c, "Already a team member");

    const [created] = await db
      .insert(teamMembers)
      .values({ teamId, userId: target.id, role })
      .returning();
    if (!created) return errors.internal(c);

    // Membership changes count as team activity for the newest-first team list.
    await db.update(teams).set({ updatedAt: new Date() }).where(eq(teams.id, teamId));

    const item: TeamMemberSummary = {
      userId: target.id,
      name: target.name,
      email: target.email,
      role: created.role,
      createdAt: created.createdAt.toISOString(),
    };
    return ok(c, item);
  })
  /**
   * POST /teams/members/remove
   * Owner-only; the owner row itself cannot be removed.
   */
  /**
   * POST /teams/delete
   * Owner-only. Removes the team, members, team folders and team assets, then releases the
   * uploaders' storage accounting and best-effort deletes the stored objects.
   */
  .post("/delete", zValidator("json", deleteTeamSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { teamId } = c.req.valid("json");
    const membership = await findMembership(teamId, session.user.id);
    if (!membership) return errors.notFound(c, "Team not found");
    if (membership.role !== "owner") return errors.forbidden(c, "Only the team owner can delete");

    const removed = await db.transaction(async (tx) => {
      const [team] = await tx.select().from(teams).where(eq(teams.id, teamId)).for("update");
      if (!team) return null;
      const teamAssets = await tx
        .select({
          userId: assets.userId,
          type: assets.type,
          fileSize: assets.fileSize,
          r2Key: assets.r2Key,
          thumbnailR2Key: assets.thumbnailR2Key,
        })
        .from(assets)
        .where(eq(assets.teamId, teamId));
      await tx.delete(teams).where(eq(teams.id, teamId));
      const storageByOwnerType = new Map<
        string,
        {
          userId: string;
          type: "image" | "video" | "audio" | "prompt";
          bytes: number;
          count: number;
        }
      >();
      for (const asset of teamAssets) {
        if (!isMeteredAssetType(asset.type)) {
          // Unknown legacy types were never metered through the storage service; keep the
          // team deletion unblocked but leave their (never-added) bytes alone.
          console.error(`[Teams] Unknown asset type for storage release: ${asset.type}`);
          continue;
        }
        const bucketKey = `${asset.userId}\0${asset.type}`;
        const acc = storageByOwnerType.get(bucketKey) ?? {
          userId: asset.userId,
          type: asset.type,
          bytes: 0,
          count: 0,
        };
        acc.bytes += asset.fileSize;
        acc.count += 1;
        storageByOwnerType.set(bucketKey, acc);
      }
      for (const { userId, type, bytes, count } of storageByOwnerType.values()) {
        await decrementAssetStorageUsage(userId, type, bytes, tx, count);
      }
      return {
        assetCount: teamAssets.length,
        keys: [
          ...new Set(
            teamAssets.flatMap((asset) =>
              [asset.r2Key, asset.thumbnailR2Key].filter((key): key is string => Boolean(key)),
            ),
          ),
        ],
      };
    });
    if (!removed) return errors.notFound(c, "Team not found");

    const r2 = c.var.r2Service;
    if (r2.isConfigured() && removed.keys.length > 0) {
      let batchDeleted = false;
      if (r2.deleteMany) {
        try {
          await r2.deleteMany(removed.keys);
          batchDeleted = true;
        } catch (error) {
          console.error("[Teams] Batched delete failed; falling back per key:", error);
        }
      }
      if (!batchDeleted) {
        for (let offset = 0; offset < removed.keys.length; offset += 8) {
          await Promise.all(
            removed.keys.slice(offset, offset + 8).map(async (key) => {
              try {
                await r2.delete(key);
              } catch (error) {
                console.error("[Teams] Failed to delete team asset object:", key, error);
              }
            }),
          );
        }
      }
    }
    return ok(c, { deleted: true, assetCount: removed.assetCount });
  })
  .post("/members/remove", zValidator("json", removeTeamMemberSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { teamId, userId } = c.req.valid("json");
    const membership = await findMembership(teamId, session.user.id);
    if (!membership) return errors.notFound(c, "Team not found");
    if (membership.role !== "owner") return errors.forbidden(c, "Only the team owner can remove");

    const [team] = await db.select().from(teams).where(eq(teams.id, teamId)).limit(1);
    if (!team) return errors.notFound(c, "Team not found");
    if (team.ownerUserId === userId) return errors.conflict(c, "Cannot remove the team owner");

    const removed = await db
      .delete(teamMembers)
      .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)))
      .returning({ userId: teamMembers.userId });
    if (removed.length === 0) return errors.notFound(c, "Team member not found");

    await db.update(teams).set({ updatedAt: new Date() }).where(eq(teams.id, teamId));

    return ok(c, { removed: true });
  });
