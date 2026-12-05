import assert from "node:assert/strict";
import test from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { adminQueryKeys, clearAdminQueryCache } from "./admin-query-cache";

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: Number.POSITIVE_INFINITY,
      },
    },
  });
}

test("admin cache from one identity is never reused by another identity", async () => {
  const queryClient = createQueryClient();
  const listInput = { page: 1, limit: 20 };

  await Promise.all([
    queryClient.fetchQuery({
      queryKey: adminQueryKeys.check("admin-a"),
      queryFn: async () => ({ isAdmin: true }),
    }),
    queryClient.fetchQuery({
      queryKey: adminQueryKeys.agentConversationList("admin-a", listInput),
      queryFn: async () => ({ runs: ["run-a"] }),
    }),
    queryClient.fetchQuery({
      queryKey: adminQueryKeys.agentConversationDetail("admin-a", "run-a"),
      queryFn: async () => ({ run: { id: "run-a" } }),
    }),
  ]);

  let userBExecutions = 0;
  const [check, list, detail] = await Promise.all([
    queryClient.fetchQuery({
      queryKey: adminQueryKeys.check("user-b"),
      queryFn: async () => {
        userBExecutions += 1;
        return { isAdmin: false };
      },
    }),
    queryClient.fetchQuery({
      queryKey: adminQueryKeys.agentConversationList("user-b", listInput),
      queryFn: async () => {
        userBExecutions += 1;
        return { runs: [] };
      },
    }),
    queryClient.fetchQuery({
      queryKey: adminQueryKeys.agentConversationDetail("user-b", "run-a"),
      queryFn: async () => {
        userBExecutions += 1;
        return { run: null };
      },
    }),
  ]);

  assert.equal(userBExecutions, 3);
  assert.deepEqual(check, { isAdmin: false });
  assert.deepEqual(list, { runs: [] });
  assert.deepEqual(detail, { run: null });
});

test("clearAdminQueryCache removes every admin identity and preserves unrelated caches", () => {
  const queryClient = createQueryClient();
  const adminAKey = adminQueryKeys.usersList("admin-a", { page: 1, search: "" });
  const adminBKey = adminQueryKeys.feedbackList("admin-b", { page: 1 });
  const userKey = ["user", "me"] as const;

  queryClient.setQueryData(adminAKey, { users: ["a"] });
  queryClient.setQueryData(adminBKey, { feedback: ["b"] });
  queryClient.setQueryData(userKey, { id: "admin-a" });

  clearAdminQueryCache(queryClient);

  assert.equal(queryClient.getQueryData(adminAKey), undefined);
  assert.equal(queryClient.getQueryData(adminBKey), undefined);
  assert.deepEqual(queryClient.getQueryData(userKey), { id: "admin-a" });
});

test("admin resource keys stay beneath their identity-scoped invalidation roots", () => {
  const userId = "admin-a";
  const identityRoot = adminQueryKeys.identityRoot(userId);
  const usersRoot = adminQueryKeys.usersRoot(userId);
  const feedbackRoot = adminQueryKeys.feedbackRoot(userId);
  const conversationsRoot = adminQueryKeys.agentConversationsRoot(userId);
  const listsRoot = adminQueryKeys.agentConversationListsRoot(userId);
  const detailsRoot = adminQueryKeys.agentConversationDetailsRoot(userId);

  const contracts = [
    [adminQueryKeys.check(userId), identityRoot],
    [adminQueryKeys.usersList(userId, { page: 1, search: "" }), usersRoot],
    [adminQueryKeys.feedbackList(userId, { page: 1 }), feedbackRoot],
    [listsRoot, conversationsRoot],
    [adminQueryKeys.agentConversationList(userId, { page: 1, limit: 20 }), listsRoot],
    [detailsRoot, conversationsRoot],
    [adminQueryKeys.agentConversationDetail(userId, "run-a"), detailsRoot],
  ] as const;

  for (const [key, root] of contracts) {
    assert.deepEqual(key.slice(0, root.length), root);
  }
  assert.notDeepEqual(identityRoot, adminQueryKeys.identityRoot("user-b"));
});
