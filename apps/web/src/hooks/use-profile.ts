import type { GetProfileDetail, UpdatePublicProfile } from "@repo/shared";
import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { userMeQueryKey } from "@/hooks/use-user-me";
import { api, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";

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
    mutationFn: (data: UpdatePublicProfile) =>
      unwrap(api.api.profiles.update.$post({ json: data })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userMeQueryKey(session) });
      invalidateProfileQueries(queryClient);
    },
  });
}
