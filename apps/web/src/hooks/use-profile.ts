import type { GetProfileDetail, UpdatePublicProfile } from "@repo/shared";
import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { canWriteAccount, userMeQueryKey, type useUserMe } from "@/hooks/use-user-me";
import { api, unwrap } from "@/lib/api";
import { accountRequest, useSession } from "@/lib/auth-client";

export const profileKeys = {
  all: ["profiles"] as const,
  details: () => [...profileKeys.all, "detail"] as const,
  detail: (params: GetProfileDetail) => [...profileKeys.details(), params] as const,
};

export function invalidateProfileQueries(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: profileKeys.all });
}

export function useProfileDetail(params: GetProfileDetail) {
  return useQuery({
    queryKey: profileKeys.detail(params),
    queryFn: () => unwrap(api.api.profiles.detail.$post({ json: params })),
    enabled: Boolean(params.handle),
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();

  return useMutation({
    mutationFn: async (data: UpdatePublicProfile) => {
      if (!canWriteAccount(queryClient, session)) throw new Error("Session changed");
      return unwrap(
        api.api.profiles.update.$post({ json: data }, accountRequest(session?.user.id)),
      );
    },
    onSuccess: ({ id, handle, bio, website }) => {
      if (id !== session?.user.id || !canWriteAccount(queryClient, session)) return;
      queryClient.setQueryData<ReturnType<typeof useUserMe>["data"]>(
        userMeQueryKey(session),
        (current) => (current ? { ...current, handle, bio, website } : current),
      );
      queryClient.invalidateQueries({ queryKey: userMeQueryKey(session) });
      invalidateProfileQueries(queryClient);
    },
  });
}
