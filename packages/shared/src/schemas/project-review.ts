import { z } from "zod";

export const reviewAccessSchema = z.object({
  projectId: z.string().uuid(),
  token: z.string().min(32).max(128).optional(),
});
export const reviewCameraSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  z: z.number().positive().max(100),
  pageId: z.string().min(1).max(100),
  screenWidth: z.number().positive().max(20000),
  screenHeight: z.number().positive().max(20000),
  cursor: z.object({ x: z.number().finite(), y: z.number().finite() }).optional(),
});
export const reviewAnchorSchema = z.object({
  pageId: z.string().min(1).max(100),
  shapeId: z.string().min(1).max(100).optional(),
  x: z.number().finite(),
  y: z.number().finite(),
  localX: z.number().finite().optional(),
  localY: z.number().finite().optional(),
});
export const reviewSyncSchema = reviewAccessSchema.extend({
  connectionId: z.string().uuid(),
  includeDocument: z.boolean().optional(),
  knownRevision: z.string().max(100).optional(),
  camera: reviewCameraSchema.optional(),
});
export const reviewLinkSchema = z.object({
  projectId: z.string().uuid(),
  action: z.enum(["enable", "disable", "reset"]),
});
export const reviewInviteSchema = z.object({
  projectId: z.string().uuid(),
  email: z.string().trim().email().max(254),
});
export const reviewInviteRevokeSchema = z.object({
  projectId: z.string().uuid(),
  invitationId: z.string().uuid(),
});
export const reviewMemberRemoveSchema = z.object({
  projectId: z.string().uuid(),
  userId: z.string().min(1).max(200),
});
export const reviewInvitationAccessSchema = z
  .object({
    token: z.string().min(32).max(128).optional(),
    invitationId: z.string().uuid().optional(),
  })
  .refine((v) => v.token || v.invitationId, "Invitation required");
export const reviewCommentAddSchema = reviewAccessSchema
  .extend({
    clientMutationId: z.string().uuid(),
    body: z.string().trim().min(1).max(5000),
    threadId: z.string().uuid().optional(),
    anchor: reviewAnchorSchema.optional(),
  })
  .refine((v) => v.threadId || v.anchor, "Anchor required for a new thread");
export const reviewCommentEditSchema = reviewAccessSchema.extend({
  commentId: z.string().uuid(),
  body: z.string().trim().min(1).max(5000),
});
export const reviewCommentDeleteSchema = reviewAccessSchema.extend({
  commentId: z.string().uuid(),
});
export const reviewThreadResolveSchema = reviewAccessSchema.extend({
  threadId: z.string().uuid(),
  resolved: z.boolean(),
});
export type ReviewAccess = z.infer<typeof reviewAccessSchema>;
export type ReviewCamera = z.infer<typeof reviewCameraSchema>;
export type ReviewAnchor = z.infer<typeof reviewAnchorSchema>;
export interface ReviewIdentity {
  id: string;
  name: string;
  image: string | null;
}
export interface ReviewComment {
  id: string;
  author: ReviewIdentity;
  body: string;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
}
export interface ReviewThread {
  id: string;
  authorId: string;
  anchor: ReviewAnchor;
  resolved: boolean;
  comments: ReviewComment[];
  createdAt: string;
}
export interface ReviewPresence {
  connectionId: string;
  user: ReviewIdentity | null;
  isOwner: boolean;
  camera: ReviewCamera | null;
}
export interface ReviewDocument {
  store: Record<string, unknown>;
  schema: unknown;
}
export interface ReviewSyncResponse {
  project: { id: string; name: string; owner: ReviewIdentity };
  viewer: { id: string | null; isOwner: boolean; canComment: boolean };
  revision: string;
  document?: ReviewDocument;
  presence: ReviewPresence[];
  threads: ReviewThread[];
}
export interface ReviewInvitation {
  id: string;
  email: string;
  status: "pending" | "sent" | "failed";
  expiresAt: string;
  createdAt: string;
}
export interface ReviewSettingsResponse {
  linkEnabled: boolean;
  token: string | null;
  members: ReviewIdentity[];
  invitations: ReviewInvitation[];
}
export interface ReviewInvitationPreview {
  invitationId: string;
  projectId: string;
  projectName: string;
  owner: ReviewIdentity;
  maskedEmail: string;
  expiresAt: string;
  emailMatches: boolean;
  accepted: boolean;
  canView: boolean;
}
export interface ReviewSharedListResponse {
  projects: { id: string; name: string; owner: ReviewIdentity; updatedAt: string }[];
  invitations: ReviewInvitationPreview[];
}
