import { type QueryClient, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";

// Keep the user prefix for balance invalidations, but recheck privileges on every new login.
export function userMeQueryKey(session: ReturnType<typeof useSession>["data"]) {
  return ["user", "me", session?.user.id ?? null, session?.session.id ?? null] as const;
}

/** Never authorize from a previous session, including a response racing a cookie change. */
export function useUserMe(
  options: {
    enabled?: boolean;
    refetchOnWindowFocus?: boolean;
    refetchOnMount?: "always";
  } = {},
  client?: QueryClient,
) {
  const { data: session, isPending, isRefetching, error } = useSession();
  const ownerId = session?.user.id;
  const pending = isPending || isRefetching;
  const query = useQuery(
    {
      ...options,
      queryKey: userMeQueryKey(session),
      queryFn: async ({ signal }) => {
        const response = await api.api.user.me.$get(undefined, { init: { signal } });
        const json = await response.json();
        if (!json.success) throw new Error(json.error?.message || "Failed to fetch user data");
        if (json.data.id !== ownerId) throw new Error("Profile does not match the session");
        return json.data;
      },
      enabled: Boolean(ownerId && !pending && !error && (options.enabled ?? true)),
    },
    client,
  );
  return {
    data:
      !pending && !error && !query.failureCount && ownerId && query.data?.id === ownerId
        ? query.data
        : undefined,
    isPending: pending || Boolean(ownerId && !error && query.isPending),
    isError: Boolean(error) || query.isError,
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
}
