import type { TeamRole } from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "../db";
import { assetFolders, assets, teamMembers } from "../db/schema";

/**
 * One asset library is either the caller's personal library or a team the caller belongs to.
 * Personal rows always have teamId = NULL; team rows always carry their teamId, so every scope
 * query also guards the opposite kind to prevent team assets leaking into personal lists.
 */
export type LibraryScope =
  | { kind: "personal"; userId: string }
  | { kind: "team"; teamId: string; userId: string; role: TeamRole };

export const LIBRARY_FORBIDDEN_MESSAGE = "Viewers cannot change the team library";

export function canWriteLibrary(scope: LibraryScope): boolean {
  return scope.kind === "personal" || scope.role !== "viewer";
}

/** Resolve an optional body teamId into a scope; null means the caller is not a team member. */
export async function resolveLibraryScope(
  userId: string,
  teamId?: string | null,
): Promise<LibraryScope | null> {
  if (!teamId) return { kind: "personal", userId };
  const [membership] = await getDb()
    .select({ teamId: teamMembers.teamId, role: teamMembers.role })
    .from(teamMembers)
    .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)))
    .limit(1);
  if (!membership) return null;
  return { kind: "team", teamId: membership.teamId, userId, role: membership.role };
}

export function folderScopeWhere(scope: LibraryScope) {
  return scope.kind === "personal"
    ? and(eq(assetFolders.userId, scope.userId), isNull(assetFolders.teamId))
    : eq(assetFolders.teamId, scope.teamId);
}

export function assetScopeWhere(scope: LibraryScope) {
  return scope.kind === "personal"
    ? and(eq(assets.userId, scope.userId), isNull(assets.teamId))
    : eq(assets.teamId, scope.teamId);
}

export function folderOwnerValues(scope: LibraryScope) {
  return { userId: scope.userId, teamId: scope.kind === "team" ? scope.teamId : null };
}

export function assetOwnerValues(scope: LibraryScope) {
  return { userId: scope.userId, teamId: scope.kind === "team" ? scope.teamId : null };
}
