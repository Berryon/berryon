import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";

export const userMeQueryKey = ["user", "me"] as const;

/** The signed-in profile; idle for visitors so public pages never request it. */
export function useUserMe() {
  const { data: session } = useSession();
  return useQuery({
    queryKey: userMeQueryKey,
    queryFn: async () => {
      const response = await api.api.user.me.$get();
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || "Failed to fetch user data");
      return json.data;
    },
    enabled: Boolean(session?.user.id),
  });
}
