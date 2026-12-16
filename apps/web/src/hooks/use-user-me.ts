import { type QueryClient, useQuery } from "@tanstack/react-query";
import { ApiError, api } from "@/lib/api";
import { isCurrentSession, useSession } from "@/lib/auth-client";

// Keep the user prefix for balance invalidations, but recheck privileges on every new login.
export function userMeQueryKey(session: ReturnType<typeof useSession>["data"]) {
  return ["user", "me", session?.user.id ?? null, session?.session.id ?? null] as const;
}

/** A queued write can outlive the render that enabled Save. Check both live sources. */
export function canWriteAccount(
  client: QueryClient,
  session: ReturnType<typeof useSession>["data"],
) {
  if (!session || !isCurrentSession(session)) return false;
  const state = client.getQueryState<{ id: string }>(userMeQueryKey(session));
  return (
    state?.status === "success" && !state.fetchFailureCount && state.data?.id === session.user.id
  );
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
  const { data: session, isPending, isRefetching, error, refetch: refetchSession } = useSession();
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
  const failure = query.failureReason ?? query.error;
  // A temporary failure is not a revocation. Keep the editor suspended without authorizing
  // from cached data, even after the automatic retry has been exhausted.
  const interrupted = Boolean(
    ownerId &&
      query.data?.id === ownerId &&
      ((error && error.status !== 401 && error.status !== 403) ||
        (!error &&
          (failure instanceof TypeError ||
            (failure instanceof ApiError && (failure.status ?? 0) >= 500)))),
  );
  return {
    data:
      !pending && !error && !failure && ownerId && query.data?.id === ownerId
        ? query.data
        : undefined,
    isPending: pending || Boolean(ownerId && !error && query.isPending),
    interrupted,
    retryCheck: error ? refetchSession : query.refetch,
    isError: Boolean(error) || query.isError,
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
}
