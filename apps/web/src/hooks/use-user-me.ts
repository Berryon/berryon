import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const userMeQueryKey = ["user", "me"] as const;

export function useUserMe() {
  return useQuery({
    queryKey: userMeQueryKey,
    queryFn: async () => {
      const response = await api.api.user.me.$get();
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || "Failed to fetch user data");
      return json.data;
    },
  });
}
