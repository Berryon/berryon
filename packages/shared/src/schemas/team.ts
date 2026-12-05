import { z } from "zod";

/** Roles kept in sync with the API team_members table and the web library UI. */
export const TEAM_ROLES = ["owner", "editor", "viewer"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

export const TEAM_NAME_MAX = 60;
export const TEAM_MAX_MEMBERS = 20;
export const TEAM_MAX_OWNED = 10;

export const teamNameSchema = z.string().trim().min(1).max(TEAM_NAME_MAX);
export const teamIdSchema = z.uuid();
export const teamRoleSchema = z.enum(TEAM_ROLES);

export const createTeamSchema = z.strictObject({ name: teamNameSchema });
export const listTeamsSchema = z.strictObject({});
export const listTeamMembersSchema = z.strictObject({ teamId: teamIdSchema });
export const addTeamMemberSchema = z.strictObject({
  teamId: teamIdSchema,
  email: z.email().max(320),
  role: z.enum(["editor", "viewer"]),
});
export const deleteTeamSchema = z.strictObject({ teamId: teamIdSchema });
export type DeleteTeam = z.infer<typeof deleteTeamSchema>;

export const removeTeamMemberSchema = z.strictObject({
  teamId: teamIdSchema,
  userId: z.string().min(1).max(128),
});

export type TeamSummary = {
  id: string;
  name: string;
  ownerUserId: string;
  role: TeamRole;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
};

export type TeamMemberSummary = {
  userId: string;
  name: string;
  email: string;
  role: TeamRole;
  createdAt: string;
};
