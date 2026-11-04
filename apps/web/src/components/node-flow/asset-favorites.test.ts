import assert from "node:assert/strict";
import test from "node:test";
import { QueryClient } from "@tanstack/react-query";
import {
  applyLibraryFavoriteToCache,
  createLibraryFavoriteController,
  patchLibraryFavoritePages,
} from "./asset-favorites";
import {
  isLibraryFavoriteListKey,
  libraryAssetListKey,
  libraryAssetQueryOptions,
  libraryAssetRequest,
  libraryAssetsFromPages,
} from "./library-assets";

const raw = (id: string, isFavorite?: unknown) => ({
  id,
  title: id,
  type: "image",
  folderId: null,
  r2Url: `https://img.berryon.art/${id}`,
  ...(isFavorite !== undefined && { isFavorite }),
});
const page = (items: unknown[], nextCursor: string | null = null) => ({ items, nextCursor });
const pages = (items: unknown[]) => ({ pages: [page(items)], pageParams: [undefined] });
const favoriteItems = (data: unknown) =>
  (data as { pages: { items: Array<{ id: string; isFavorite: boolean }> }[] }).pages[0].items;
const favoriteFlags = (data: unknown) =>
  favoriteItems(data).map((item) => [item.id, item.isFavorite] as const);

test("favoriteOnly request composes with search and cursor without changing folder semantics", () => {
  assert.deepEqual(libraryAssetRequest(undefined, ""), { limit: 50 });
  assert.deepEqual(libraryAssetRequest(null, ""), { folderId: null, limit: 50 });
  assert.deepEqual(libraryAssetRequest("folder", "  lipstick  ", "cursor"), {
    search: "lipstick",
    cursor: "cursor",
    limit: 50,
  });
  assert.deepEqual(libraryAssetRequest(undefined, "", undefined, true), {
    favoriteOnly: true,
    limit: 50,
  });
  assert.deepEqual(libraryAssetRequest(undefined, "", "cursor", true), {
    favoriteOnly: true,
    cursor: "cursor",
    limit: 50,
  });
  assert.deepEqual(libraryAssetRequest(undefined, "  lipstick  ", undefined, true), {
    favoriteOnly: true,
    search: "lipstick",
    limit: 50,
  });
  // Favorites are cross-folder: a folder argument never narrows the favorites query.
  assert.deepEqual(libraryAssetRequest("folder", "", undefined, true), {
    favoriteOnly: true,
    limit: 50,
  });
});

test("the favorites view has its own cache key and loads a cross-folder request", async () => {
  const client = new QueryClient();
  const calls: unknown[] = [];
  const favorites = libraryAssetQueryOptions({
    ownerId: "A",
    scopeKey: "opening",
    folderId: undefined,
    search: "",
    favoriteOnly: true,
    enabled: true,
    load: async (request) => {
      calls.push(request);
      return page([raw("favorite", true)]);
    },
  });
  const all = libraryAssetQueryOptions({
    ownerId: "A",
    scopeKey: "opening",
    folderId: undefined,
    search: "",
    enabled: true,
    load: async () => page([]),
  });
  assert.notDeepEqual(favorites.queryKey, all.queryKey);
  assert.deepEqual(favoriteKeys(), [
    [true, "favorites"],
    [false, "all"],
  ]);
  const data = await client.fetchInfiniteQuery(favorites);
  assert.deepEqual(calls, [{ favoriteOnly: true, limit: 50 }]);
  assert.deepEqual(
    libraryAssetsFromPages(data.pages).map((item) => [item.id, item.isFavorite]),
    [["favorite", true]],
  );
  client.clear();

  function favoriteKeys() {
    return [favorites.queryKey, all.queryKey].map((key) => [isLibraryFavoriteListKey(key), key[4]]);
  }
});

test("isFavorite parsing keeps real booleans and defaults missing or malformed values to false", () => {
  const items = libraryAssetsFromPages([
    page([
      raw("yes", true),
      raw("no", false),
      raw("missing"),
      { ...raw("string"), isFavorite: "true" },
      { ...raw("number"), isFavorite: 1 },
      { ...raw("object"), isFavorite: {} },
    ]),
  ]);
  assert.deepEqual(
    items.map((item) => [item.id, item.isFavorite]),
    [
      ["yes", true],
      ["no", false],
      ["missing", false],
      ["string", false],
      ["number", false],
      ["object", false],
    ],
  );
});

test("patching flips flags in place and drops unfavorited rows only from favorites", () => {
  const folder = pages([raw("a", false), raw("b", true)]);
  const favorited = patchLibraryFavoritePages(folder, { assetId: "a", isFavorite: true }, false);
  assert.deepEqual(favoriteFlags(favorited), [
    ["a", true],
    ["b", true],
  ]);
  assert.deepEqual(favoriteFlags(folder), [
    ["a", false],
    ["b", true],
  ]);

  const favorites = pages([raw("a", true), raw("b", true)]);
  const removed = patchLibraryFavoritePages(favorites, { assetId: "a", isFavorite: false }, true);
  assert.deepEqual(favoriteFlags(removed), [["b", true]]);

  const untouched = pages([raw("b", true)]);
  assert.equal(
    patchLibraryFavoritePages(untouched, { assetId: "a", isFavorite: true }, false),
    untouched,
  );
  assert.equal(patchLibraryFavoritePages(null, { assetId: "a", isFavorite: true }, false), null);
});

test("cache patching covers this opening, leaves other scopes alone, and rolls back", () => {
  const client = new QueryClient();
  const folderKey = libraryAssetListKey({
    ownerId: "A",
    scopeKey: "opening",
    folderId: null,
    search: "",
  });
  const favoritesKey = libraryAssetListKey({
    ownerId: "A",
    scopeKey: "opening",
    folderId: undefined,
    search: "",
    favoriteOnly: true,
  });
  const otherOwnerKey = libraryAssetListKey({
    ownerId: "B",
    scopeKey: "opening",
    folderId: null,
    search: "",
  });
  const folder = pages([raw("a", false), raw("b", false)]);
  const favorites = pages([raw("a", true)]);
  const otherOwner = pages([raw("a", true)]);
  client.setQueryData(folderKey, folder);
  client.setQueryData(favoritesKey, favorites);
  client.setQueryData(otherOwnerKey, otherOwner);

  const rollback = applyLibraryFavoriteToCache(client, {
    ownerId: "A",
    scopeKey: "opening",
    change: { assetId: "a", isFavorite: false },
  });
  assert.deepEqual(favoriteFlags(client.getQueryData(folderKey)), [
    ["a", false],
    ["b", false],
  ]);
  assert.deepEqual(favoriteFlags(client.getQueryData(favoritesKey)), []);
  assert.deepEqual(client.getQueryData(otherOwnerKey), otherOwner);

  rollback();
  assert.deepEqual(client.getQueryData(folderKey), folder);
  assert.deepEqual(client.getQueryData(favoritesKey), favorites);
  assert.deepEqual(client.getQueryData(otherOwnerKey), otherOwner);
  client.clear();
});

test("rolling back one toggle keeps a concurrent toggle's optimistic record", () => {
  const client = new QueryClient();
  const folderKey = libraryAssetListKey({
    ownerId: "A",
    scopeKey: "opening",
    folderId: null,
    search: "",
  });
  client.setQueryData(folderKey, pages([raw("a", false), raw("b", false)]));

  const rollbackA = applyLibraryFavoriteToCache(client, {
    ownerId: "A",
    scopeKey: "opening",
    change: { assetId: "a", isFavorite: true },
  });
  applyLibraryFavoriteToCache(client, {
    ownerId: "A",
    scopeKey: "opening",
    change: { assetId: "b", isFavorite: true },
  });
  rollbackA();
  assert.deepEqual(favoriteFlags(client.getQueryData(folderKey)), [
    ["a", false],
    ["b", true],
  ]);
  client.clear();
});

test("controller applies optimistically, deduplicates in-flight toggles, and retries failures", async () => {
  let fail = true;
  const calls: Array<[string, boolean]> = [];
  const applied: string[] = [];
  let rolledBack = 0;
  let notifications = 0;
  const controller = createLibraryFavoriteController({
    update: async (assetId, isFavorite) => {
      calls.push([assetId, isFavorite]);
      if (fail) throw new Error("offline");
    },
    apply: (change) => {
      applied.push(`${change.assetId}:${change.isFavorite}`);
      return () => {
        rolledBack += 1;
      };
    },
    notify: () => {
      notifications += 1;
    },
  });
  assert.deepEqual(controller.snapshot(), { pendingIds: [], failed: null });

  const first = controller.toggle({ assetId: "a", isFavorite: true });
  assert.deepEqual(controller.snapshot().pendingIds, ["a"]);
  assert.equal(await controller.toggle({ assetId: "a", isFavorite: true }), false);
  assert.equal(await first, false);
  assert.deepEqual(calls, [["a", true]]);
  assert.equal(rolledBack, 1);
  assert.deepEqual(controller.snapshot().failed, { assetId: "a", isFavorite: true });

  fail = false;
  const beforeRetry = notifications;
  assert.equal(await controller.retry(), true);
  assert.deepEqual(calls, [
    ["a", true],
    ["a", true],
  ]);
  assert.equal(rolledBack, 1);
  assert.deepEqual(applied, ["a:true", "a:true"]);
  assert.deepEqual(controller.snapshot(), { pendingIds: [], failed: null });
  assert.ok(notifications > beforeRetry);
  assert.equal(await controller.retry(), false);
});

test("disposing a controller stops notifications and pending retries", async () => {
  let finishUpdate!: () => void;
  let notified = 0;
  let rolledBack = 0;
  const controller = createLibraryFavoriteController({
    update: () =>
      new Promise<void>((resolve) => {
        finishUpdate = resolve;
      }),
    apply: () => () => {
      rolledBack += 1;
    },
    notify: () => {
      notified += 1;
    },
  });
  const pending = controller.toggle({ assetId: "a", isFavorite: true });
  controller.dispose();
  finishUpdate();
  assert.equal(await pending, true);
  const afterDispose = notified;
  assert.deepEqual(controller.snapshot(), { pendingIds: [], failed: null });
  assert.equal(await controller.toggle({ assetId: "b", isFavorite: true }), false);
  assert.equal(await controller.retry(), false);
  assert.equal(rolledBack, 0);
  assert.equal(notified, afterDispose);
});
