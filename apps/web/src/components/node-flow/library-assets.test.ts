import assert from "node:assert/strict";
import test from "node:test";
import { InfiniteQueryObserver, QueryClient } from "@tanstack/react-query";
import {
  libraryAssetQueryOptions,
  libraryAssetRequest,
  libraryAssetsFromPages,
} from "./library-assets";
import { createLibraryUploadArchive } from "./library-assets-upload";

const asset = (id: string, type = "image") => ({
  id,
  type,
  title: id,
  folderId: null,
  r2Url: `https://img.berryon.art/${id}`,
  createdAt: "2026-10-20T00:00:00Z",
});
const page = (items: unknown[], nextCursor: string | null = null) => ({ items, nextCursor });
const options = (ownerId: string | null, scopeKey: string, folderId: string | null | undefined) =>
  libraryAssetQueryOptions({
    ownerId,
    scopeKey,
    folderId,
    search: "",
    enabled: true,
    load: async () => page([]),
  });

test("all, unfiled, specific folder and search preserve distinct request and cache scopes", () => {
  assert.deepEqual(libraryAssetRequest(undefined, ""), { limit: 50 });
  assert.deepEqual(libraryAssetRequest(null, ""), { folderId: null, limit: 50 });
  assert.deepEqual(libraryAssetRequest("folder", "", "cursor"), {
    folderId: "folder",
    cursor: "cursor",
    limit: 50,
  });
  assert.deepEqual(libraryAssetRequest("folder", "  lipstick  ", "cursor"), {
    search: "lipstick",
    cursor: "cursor",
    limit: 50,
  });
  const keys = [
    options("A", "1", undefined),
    options("A", "1", null),
    options("A", "1", "folder"),
    options("B", "1", null),
    options("A", "2", null),
  ].map((item) => JSON.stringify(item.queryKey));
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(options(null, "1", null).enabled, false);
});

test("media filtering rejects prompt/broken URLs, deduplicates pages and preserves real creation dates", () => {
  const items = libraryAssetsFromPages([
    page([
      asset("image"),
      asset("prompt", "prompt"),
      { ...asset("bad"), r2Url: "javascript:alert(1)" },
      { ...asset("missing"), r2Url: null },
      { ...asset("broken"), r2Url: "not-a-url" },
      null,
    ]),
    page([asset("image"), asset("video", "video")]),
  ]);
  assert.deepEqual(
    items.map((item) => [item.id, item.type, item.createdAt]),
    [
      ["image", "image", "2026-10-20T00:00:00Z"],
      ["video", "video", "2026-10-20T00:00:00Z"],
    ],
  );
});

test("a prompt-only first page remains pageable and later image/video pages use the server cursor", async () => {
  const client = new QueryClient();
  const calls: { folderId?: string | null; cursor?: string }[] = [];
  const observer = new InfiniteQueryObserver(client, {
    ...libraryAssetQueryOptions({
      ownerId: "A",
      scopeKey: "opening",
      folderId: null,
      search: "",
      enabled: false,
      load: async (request, signal) => {
        assert.equal(signal.aborted, false);
        calls.push(request);
        return request.cursor
          ? page([asset("video", "video")])
          : page([asset("prompt", "prompt")], "next");
      },
    }),
    gcTime: Infinity,
  });
  await observer.refetch();
  assert.equal(observer.getCurrentResult().hasNextPage, true);
  assert.deepEqual(libraryAssetsFromPages(observer.getCurrentResult().data!.pages), []);
  await observer.fetchNextPage();
  assert.deepEqual(calls, [
    { folderId: null, limit: 50 },
    { folderId: null, limit: 50, cursor: "next" },
  ]);
  assert.deepEqual(
    libraryAssetsFromPages(observer.getCurrentResult().data!.pages).map((item) => item.id),
    ["video"],
  );
  assert.equal(observer.getCurrentResult().hasNextPage, false);
  observer.destroy();
  client.clear();
});

test("closing an opening aborts its request and later owner/opening keys cannot read its data", async () => {
  const client = new QueryClient();
  let signal: AbortSignal | undefined;
  const query = libraryAssetQueryOptions({
    ownerId: "A",
    scopeKey: "opening-1",
    folderId: null,
    search: "",
    enabled: true,
    load: (_request, currentSignal) =>
      new Promise((_resolve, reject) => {
        signal = currentSignal;
        currentSignal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
      }),
  });
  const pending = client.fetchInfiniteQuery(query).catch(() => null);
  await client.cancelQueries({ queryKey: query.queryKey, exact: true });
  assert.equal(signal?.aborted, true);
  await pending;
  assert.equal(client.getQueryData(options("B", "opening-1", null).queryKey), undefined);
  assert.equal(client.getQueryData(options("A", "opening-2", null).queryKey), undefined);
  client.clear();
});

test("failed filing retains asset/target and retries only the move, while Others needs no move", async () => {
  let fails = true;
  const calls: string[][] = [];
  const shown: (string | null)[] = [];
  const archive = createLibraryUploadArchive({
    update: async (id, folder) => {
      calls.push([id, folder]);
      if (fails) throw new Error("offline");
    },
    onArchived: (folder) => shown.push(folder),
    notify: () => {},
  });
  assert.equal(await archive.archive("uploaded", "target", "Lipstick video"), false);
  assert.deepEqual(archive.snapshot(), [
    { assetId: "uploaded", folderId: "target", title: "Lipstick video", pending: false },
  ]);
  assert.deepEqual(shown, []);
  fails = false;
  assert.equal(await archive.retry("uploaded"), true);
  assert.deepEqual(calls, [
    ["uploaded", "target"],
    ["uploaded", "target"],
  ]);
  assert.deepEqual(archive.snapshot(), []);
  assert.equal(await archive.archive("root-upload", null, "Root image"), true);
  assert.deepEqual(shown, ["target", null]);
  assert.equal(calls.length, 2);
});

test("filing freezes its scope across disabled/re-enabled and closed/reopened lifetimes", async () => {
  for (const transition of ["disabled", "closed"]) {
    let finish!: () => void;
    let shown = 0;
    let calls = 0;
    const archive = createLibraryUploadArchive({
      update: () => {
        calls++;
        return new Promise<void>((resolve) => {
          finish = resolve;
        });
      },
      onArchived: () => {
        shown++;
      },
      notify: () => {},
    });
    const first = archive.archive("uploaded", "old-folder", "Old file");
    assert.equal(await archive.archive("uploaded", "other-folder", "Old file"), false);
    assert.equal(calls, 1);
    if (transition === "disabled") {
      archive.sync(false);
      archive.sync(true);
    } else {
      archive.dispose();
      archive.mount();
    }
    finish();
    assert.equal(await first, false);
    assert.equal(shown, 0);
    assert.deepEqual(archive.snapshot(), []);
  }
});
