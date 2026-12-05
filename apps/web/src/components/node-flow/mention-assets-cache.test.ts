import assert from "node:assert/strict";
import test from "node:test";
import { onlineManager, QueryClient, QueryObserver } from "@tanstack/react-query";
import {
  mentionAssetCacheOptions,
  mentionAssetRequest,
  mentionFolderCacheOptions,
  mentionRecentCacheOptions,
  readMentionAssetSettlement,
  readMentionSearchSnapshot,
  subscribeMentionSnapshotInvalidation,
} from "./mention-assets-cache";

const assetOptions = (userId: string | null, open = true) =>
  mentionAssetCacheOptions({
    userId,
    open,
    folderId: undefined,
    search: "portrait",
  });

const unfiledOptions = (userId: string | null, open = true) =>
  mentionAssetCacheOptions({ userId, open, folderId: null, search: "" });

test("switching accounts never exposes the previous user's asset or folder cache", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  for (const options of [assetOptions, mentionFolderCacheOptions, unfiledOptions]) {
    const observer = new QueryObserver<string[]>(client, {
      ...options("alice", true),
      queryFn: async () => ["alice-private"],
    });
    const unsubscribe = observer.subscribe(() => {});
    await observer.refetch();
    assert.deepEqual(observer.getCurrentResult().data, ["alice-private"]);
    observer.setOptions({ ...options("bob", true), queryFn: async () => ["bob-private"] });
    assert.equal(observer.getCurrentResult().data, undefined);
    await observer.refetch();
    assert.deepEqual(observer.getCurrentResult().data, ["bob-private"]);
    assert.deepEqual(client.getQueryData(options("alice", true).queryKey), ["alice-private"]);
    assert.deepEqual(client.getQueryData(options("bob", true).queryKey), ["bob-private"]);
    observer.setOptions({ ...options(null, true), queryFn: async () => ["must-not-load"] });
    assert.equal(observer.getCurrentResult().data, undefined);
    assert.equal(observer.getCurrentResult().fetchStatus, "idle");
    unsubscribe();
    observer.destroy();
  }
  client.clear();
});

test("existing asset and folder invalidation prefixes refetch the active mention queries", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  let assetFetches = 0;
  let folderFetches = 0;
  const assets = new QueryObserver<number>(client, {
    ...assetOptions("alice"),
    queryFn: async () => ++assetFetches,
  });
  const folders = new QueryObserver<number>(client, {
    ...mentionFolderCacheOptions("alice", true),
    queryFn: async () => ++folderFetches,
  });
  const unsubscribeAssets = assets.subscribe(() => {});
  const unsubscribeFolders = folders.subscribe(() => {});
  await Promise.all([assets.refetch(), folders.refetch()]);
  assert.equal(assetFetches, 1);
  assert.equal(folderFetches, 1);
  client.setQueryData(["projects", "alice"], "untouched");

  await client.invalidateQueries({ queryKey: ["assets"] });
  assert.equal(assetFetches, 2);
  assert.equal(assets.getCurrentResult().data, 2);
  assert.equal(folderFetches, 1);
  await client.invalidateQueries({ queryKey: ["asset-folders"] });
  assert.equal(folderFetches, 2);
  assert.equal(folders.getCurrentResult().data, 2);
  assert.equal(client.getQueryState(["projects", "alice"])?.isInvalidated, false);
  unsubscribeAssets();
  unsubscribeFolders();
  assets.destroy();
  folders.destroy();
  client.clear();
});

test("closed and unauthenticated observers remain idle, and folder/search scopes keep separate data", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let requests = 0;
  for (const options of [
    assetOptions(null),
    assetOptions("alice", false),
    mentionFolderCacheOptions(null, true),
    mentionFolderCacheOptions("alice", false),
    unfiledOptions(null),
    unfiledOptions("alice", false),
    mentionAssetCacheOptions({
      userId: "alice",
      open: true,
      folderId: undefined,
      search: "",
    }),
  ]) {
    const observer = new QueryObserver<number>(client, {
      ...options,
      queryFn: async () => ++requests,
    });
    const unsubscribe = observer.subscribe(() => {});
    assert.equal(observer.getCurrentResult().fetchStatus, "idle");
    unsubscribe();
    observer.destroy();
  }
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(requests, 0);
  const folder = mentionAssetCacheOptions({
    userId: "alice",
    open: true,
    folderId: "folder-a",
    search: "",
  });
  const search = assetOptions("alice");
  const root = mentionAssetCacheOptions({
    userId: "alice",
    open: true,
    folderId: undefined,
    search: "",
  });
  const unfiled = unfiledOptions("alice");
  client.setQueryData(unfiled.queryKey, ["unfiled-image"]);
  assert.equal(client.getQueryData(root.queryKey), undefined);
  assert.equal(client.getQueryData(folder.queryKey), undefined);
  assert.equal(client.getQueryData(search.queryKey), undefined);
  client.setQueryData(folder.queryKey, ["folder-image"]);
  assert.equal(client.getQueryData(search.queryKey), undefined);
  client.setQueryData(search.queryKey, ["search-image"]);
  assert.deepEqual(client.getQueryData(folder.queryKey), ["folder-image"]);
  assert.deepEqual(client.getQueryData(unfiled.queryKey), ["unfiled-image"]);
  assert.equal(client.getQueryData(root.queryKey), undefined);
  client.clear();
});

test("request serialization keeps omitted, unfiled and specific folder scopes distinct", () => {
  const serialize = (folderId: string | null | undefined, search = "") =>
    JSON.parse(JSON.stringify(mentionAssetRequest(folderId, search)));
  assert.deepEqual(serialize(undefined), { type: "image", limit: 50 });
  assert.deepEqual(serialize(null), { type: "image", limit: 50, folderId: null });
  assert.deepEqual(serialize("folder-a"), { type: "image", limit: 50, folderId: "folder-a" });
  assert.deepEqual(serialize(null, " portrait "), { type: "image", limit: 20, search: "portrait" });
  assert.deepEqual(serialize("folder-a", "portrait"), {
    type: "image",
    limit: 20,
    search: "portrait",
  });
  assert.equal("cursor" in mentionAssetRequest(null, ""), false);
});

test("an active observer fetches Others and UUID scopes, searches globally, and stays idle at root", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const root = mentionAssetCacheOptions({
    userId: "alice",
    open: true,
    folderId: undefined,
    search: "",
  });
  let requests = 0;
  const observer = new QueryObserver<string>(client, {
    ...root,
    queryFn: async () => {
      requests++;
      return "root-must-not-load";
    },
  });
  const unsubscribe = observer.subscribe(() => {});
  assert.equal(observer.getCurrentResult().fetchStatus, "idle");
  observer.setOptions({
    ...unfiledOptions("alice"),
    queryFn: async () => {
      requests++;
      return "unfiled";
    },
  });
  await observer.refetch();
  assert.equal(observer.getCurrentResult().data, "unfiled");
  assert.equal(requests, 1);
  const folder = mentionAssetCacheOptions({
    userId: "alice",
    open: true,
    folderId: "folder-a",
    search: "",
  });
  observer.setOptions({
    ...folder,
    queryFn: async () => {
      requests++;
      return "folder-a";
    },
  });
  assert.equal(observer.getCurrentResult().data, undefined);
  await observer.refetch();
  assert.equal(observer.getCurrentResult().data, "folder-a");
  assert.equal(requests, 2);
  observer.setOptions({
    ...assetOptions("alice"),
    queryFn: async () => {
      requests++;
      return "all-folder-search";
    },
  });
  await observer.refetch();
  assert.equal(observer.getCurrentResult().data, "all-folder-search");
  assert.equal(requests, 3);
  observer.setOptions({
    ...root,
    queryFn: async () => {
      requests++;
      return "root-must-not-load";
    },
  });
  assert.equal(observer.getCurrentResult().data, undefined);
  assert.equal(observer.getCurrentResult().fetchStatus, "idle");
  assert.equal(requests, 3);
  assert.equal(client.getQueryData(unfiledOptions("alice").queryKey), "unfiled");
  assert.equal(client.getQueryData(folder.queryKey), "folder-a");
  unsubscribe();
  observer.destroy();
  client.clear();
});

test("search success cache lasts five minutes without renewing on reads; folders always request", async () => {
  const client = new QueryClient();
  let searchFetches = 0;
  const search = { ...assetOptions("alice"), queryFn: async () => ++searchFetches };
  assert.equal(await client.fetchQuery(search), 1);
  const firstUpdatedAt = client.getQueryState(search.queryKey)?.dataUpdatedAt;
  assert.equal(await client.fetchQuery(search), 1);
  assert.equal(client.getQueryState(search.queryKey)?.dataUpdatedAt, firstUpdatedAt);
  client.setQueryData(search.queryKey, 1, { updatedAt: Date.now() - 300_001 });
  assert.equal(await client.fetchQuery(search), 2);
  let folderFetches = 0;
  const folder = { ...unfiledOptions("alice"), queryFn: async () => ++folderFetches };
  assert.equal(await client.fetchQuery(folder), 1);
  assert.equal(await client.fetchQuery(folder), 2);
  client.clear();
});

test("failed offline requests settle without retry and never become five-minute success cache", async () => {
  const client = new QueryClient();
  let calls = 0;
  const options = {
    ...assetOptions("alice"),
    queryFn: async () => {
      calls++;
      throw new Error("offline");
    },
  };
  onlineManager.setOnline(false);
  try {
    await assert.rejects(client.fetchQuery(options), /offline/);
    assert.equal(calls, 1);
    assert.equal(client.getQueryData(options.queryKey), undefined);
    assert.equal(client.getQueryState(options.queryKey)?.status, "error");
    await assert.rejects(client.fetchQuery(options), /offline/);
    assert.equal(calls, 2);
    onlineManager.setOnline(true);
    assert.deepEqual(await client.fetchQuery({ ...options, queryFn: async () => ["recovered"] }), [
      "recovered",
    ]);
    assert.equal(client.getQueryState(options.queryKey)?.status, "success");
  } finally {
    onlineManager.setOnline(true);
    client.clear();
  }
});

test("latest-query display snapshots are per user and ignored after existing asset invalidation", async () => {
  const client = new QueryClient();
  const alice = mentionRecentCacheOptions("alice");
  const bob = mentionRecentCacheOptions("bob");
  client.setQueryData(alice.queryKey, { query: "alice-private", items: [] });
  client.setQueryData(bob.queryKey, { query: "bob-private", items: [] });
  assert.equal(readMentionSearchSnapshot(client, "alice")?.query, "alice-private");
  assert.equal(readMentionSearchSnapshot(client, "bob")?.query, "bob-private");
  assert.equal(readMentionSearchSnapshot(client, null), null);
  await client.invalidateQueries({ queryKey: ["assets"] });
  assert.equal(readMentionSearchSnapshot(client, "alice"), null);
  assert.equal(readMentionSearchSnapshot(client, "bob"), null);
  client.setQueryData(alice.queryKey, { query: "updated", items: [] });
  assert.equal(readMentionSearchSnapshot(client, "alice")?.query, "updated");
  assert.equal(readMentionSearchSnapshot(client, "bob"), null);
  client.clear();
});

test("consumed request signals abort on close and cannot populate another account's key", async () => {
  const client = new QueryClient();
  const alice = assetOptions("alice");
  let aborted = false;
  const pending = client.fetchQuery({
    ...alice,
    queryFn: ({ signal }) =>
      new Promise<string[]>((_resolve, reject) => {
        signal.addEventListener("abort", () => {
          aborted = true;
          reject(new Error("aborted"));
        });
      }),
  });
  const rejection = assert.rejects(pending);
  await client.cancelQueries({ queryKey: alice.queryKey, exact: true });
  await rejection;
  assert.equal(aborted, true);
  assert.equal(client.getQueryData(alice.queryKey), undefined);
  assert.equal(client.getQueryData(assetOptions("bob").queryKey), undefined);
  client.clear();
});

test("all mounted display observers discard a mutation-invalidated latest snapshot", async () => {
  const client = new QueryClient();
  const key = mentionRecentCacheOptions("alice").queryKey;
  client.setQueryData(key, { query: "Image", items: [] });
  const calls = [0, 0];
  const unsubscribe = calls.map((_, index) =>
    subscribeMentionSnapshotInvalidation(client, "alice", () => {
      calls[index]++;
    }),
  );
  await client.invalidateQueries({ queryKey: ["assets"] });
  assert.deepEqual(calls, [1, 1]);
  assert.equal(readMentionSearchSnapshot(client, "alice"), null);
  for (const stop of unsubscribe) stop();
  client.setQueryData(key, { query: "Image", items: [] });
  await client.invalidateQueries({ queryKey: ["assets"] });
  let reopened = 0;
  const stop = subscribeMentionSnapshotInvalidation(client, "alice", () => {
    reopened++;
  });
  assert.equal(reopened, 1);
  assert.equal(readMentionSearchSnapshot(client, "alice"), null);
  stop();
  client.clear();
});

test("invalidated successes cannot refill display, while failed refresh clears it and explicit re-open recovers", async () => {
  const client = new QueryClient();
  const options = assetOptions("alice");
  const items = [
    {
      folderId: null,
      part: {
        type: "asset" as const,
        assetId: "image",
        title: "Image",
        media: { url: "https://example.com/image" },
      },
    },
  ];
  let fail = false;
  const queryFn = async () => {
    if (fail) throw new Error("offline refresh");
    return items;
  };
  const observer = new QueryObserver(client, { ...options, queryFn });
  const stop = observer.subscribe(() => {});
  await observer.refetch();
  assert.deepEqual(readMentionAssetSettlement(client, options.queryKey), items);
  // Invalidation without refetch first exposes the stale-success window the hook must reject.
  await client.invalidateQueries({ queryKey: ["assets"], refetchType: "none" });
  assert.equal(client.getQueryState(options.queryKey)?.status, "success");
  assert.equal(readMentionAssetSettlement(client, options.queryKey), undefined);
  fail = true;
  await client.invalidateQueries({ queryKey: ["assets"] });
  assert.equal(observer.getCurrentResult().isError, true);
  assert.equal(client.getQueryState(options.queryKey)?.isInvalidated, true);
  assert.deepEqual(readMentionAssetSettlement(client, options.queryKey), []);
  observer.setOptions({ ...assetOptions("alice", false), queryFn });
  fail = false;
  observer.setOptions({ ...options, queryFn });
  await observer.refetch();
  assert.deepEqual(readMentionAssetSettlement(client, options.queryKey), items);
  assert.equal(client.getQueryState(options.queryKey)?.isInvalidated, false);
  stop();
  observer.destroy();
  client.clear();
});
