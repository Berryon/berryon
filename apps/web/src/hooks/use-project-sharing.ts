import type {
  ReviewInvitationPreview,
  ReviewSettingsResponse,
  ReviewSharedListResponse,
  reviewInvitationAccessSchema,
  reviewInviteRevokeSchema,
  reviewInviteSchema,
  reviewLinkSchema,
  reviewMemberRemoveSchema,
} from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import { api, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";

type ReviewLinkInput = z.infer<typeof reviewLinkSchema>;
type ReviewInviteInput = z.infer<typeof reviewInviteSchema>;
type ReviewInviteRevokeInput = z.infer<typeof reviewInviteRevokeSchema>;
type ReviewMemberRemoveInput = z.infer<typeof reviewMemberRemoveSchema>;
type ReviewInvitationAccess = z.infer<typeof reviewInvitationAccessSchema>;
type ReviewInvitationViewer = { userId: string | null; emailVerified: boolean };
type ReviewViewer = { userId: string | null };

export const projectSharingKeys = {
  all: ["project-sharing"] as const,
  settingsProject: (projectId: string) =>
    [...projectSharingKeys.all, "settings", projectId] as const,
  settings: (projectId: string, viewer: ReviewViewer) =>
    [...projectSharingKeys.settingsProject(projectId), viewer.userId] as const,
  invitationAccess: (access: ReviewInvitationAccess) =>
    [...projectSharingKeys.all, "invitation", access] as const,
  invitation: (access: ReviewInvitationAccess, viewer: ReviewInvitationViewer) =>
    [...projectSharingKeys.invitationAccess(access), viewer.userId, viewer.emailVerified] as const,
  sharedLists: () => [...projectSharingKeys.all, "shared-list"] as const,
  sharedList: (viewer: ReviewInvitationViewer) =>
    [...projectSharingKeys.sharedLists(), viewer.userId, viewer.emailVerified] as const,
};

export function useProjectSharingSettings(projectId: string, enabled = true) {
  const { data: session, isPending } = useSession();
  const userId = session?.user.id ?? null;
  return useQuery<ReviewSettingsResponse>({
    queryKey: projectSharingKeys.settings(projectId, { userId }),
    queryFn: () => unwrap(api.api["project-review"].settings.$post({ json: { projectId } })),
    enabled: enabled && !isPending && Boolean(projectId && userId),
  });
}

export function useUpdateReviewLink() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ReviewLinkInput) => ({
      settings: await unwrap(api.api["project-review"].link.$post({ json: input })),
      userId: session?.user.id ?? null,
    }),
    onSuccess: ({ settings, userId }, input) => {
      if (!userId) return;
      queryClient.setQueryData(projectSharingKeys.settings(input.projectId, { userId }), settings);
    },
  });
}

export function useInviteReviewMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ReviewInviteInput) =>
      unwrap(api.api["project-review"].invite.$post({ json: input })),
    onSuccess: (_invitation, input) => {
      queryClient.invalidateQueries({
        queryKey: projectSharingKeys.settingsProject(input.projectId),
      });
    },
  });
}

export function useRevokeReviewInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ReviewInviteRevokeInput) =>
      unwrap(api.api["project-review"]["invite-revoke"].$post({ json: input })),
    onSuccess: (_result, input) => {
      queryClient.invalidateQueries({
        queryKey: projectSharingKeys.settingsProject(input.projectId),
      });
    },
  });
}

export function useRemoveReviewMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ReviewMemberRemoveInput) =>
      unwrap(api.api["project-review"]["member-remove"].$post({ json: input })),
    onSuccess: (_result, input) => {
      queryClient.invalidateQueries({
        queryKey: projectSharingKeys.settingsProject(input.projectId),
      });
    },
  });
}

export function useReviewInvitationPreview(access: ReviewInvitationAccess, enabled = true) {
  const { data: session } = useSession();
  return useQuery<ReviewInvitationPreview>({
    queryKey: projectSharingKeys.invitation(access, {
      userId: session?.user.id ?? null,
      emailVerified: session?.user.emailVerified === true,
    }),
    queryFn: () => unwrap(api.api["project-review"]["invite-preview"].$post({ json: access })),
    enabled: enabled && Boolean(access.token || access.invitationId),
    retry: false,
  });
}

export function useAcceptReviewInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (access: ReviewInvitationAccess) =>
      unwrap(api.api["project-review"]["invite-accept"].$post({ json: access })),
    onSuccess: (_result, access) => {
      queryClient.invalidateQueries({ queryKey: projectSharingKeys.invitationAccess(access) });
      queryClient.invalidateQueries({ queryKey: projectSharingKeys.sharedLists() });
    },
  });
}

export function useSharedReviewProjects() {
  const { data: session, isPending } = useSession();
  const viewer = {
    userId: session?.user.id ?? null,
    emailVerified: session?.user.emailVerified === true,
  };
  return useQuery<ReviewSharedListResponse>({
    queryKey: projectSharingKeys.sharedList(viewer),
    queryFn: () => unwrap(api.api["project-review"]["shared-list"].$post({ json: {} })),
    enabled: !isPending && Boolean(viewer.userId),
  });
}
