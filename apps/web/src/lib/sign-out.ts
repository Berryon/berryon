import type { QueryClient } from "@tanstack/react-query";
import { clearAdminQueryCache } from "./admin-query-cache";
import { authClient } from "./auth-client";

export async function signOutAccount(queryClient: QueryClient): Promise<boolean> {
  clearAdminQueryCache(queryClient);
  try {
    const result = await authClient.signOut();
    if (result.error) return false;
  } catch {
    return false;
  }
  queryClient.removeQueries({ queryKey: ["user", "me"] });
  return true;
}
