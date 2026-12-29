import assert from "node:assert/strict";
import test from "node:test";
import { readNodeFlowVideoDuration } from "@/lib/node-flow-frame";
import { createLibraryInsert, type LibraryInsertScope, libraryCopiedMedia } from "./library-insert";
import type { NodeFlowLibraryAsset } from "./library-types";

const asset: NodeFlowLibraryAsset = {
  id: "source",
  title: "Original video",
  type: "video",
  r2Url: "https://img.berryon.ai/assets/source.mp4",
  folderId: null,
  isFavorite: false,
};
const response = {
  id: "project-copy",
  r2Url: "https://img.berryon.ai/projects/project/images/copy.mp4",
  mediaType: "video",
  width: 1920,
  height: 1080,
};
const scope: LibraryInsertScope = {
  open: true,
  ownerId: "A",
  projectId: "project",
  disabled: false,
};
function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<unknown>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function fixture(
  readVideoDuration: (url: string) => Promise<number | undefined> = async () => undefined,
) {
  const requests: { assetId: string; projectId: string }[] = [];
  const copies: ReturnType<typeof deferred>[] = [];
  const inserted: unknown[][] = [];
  let accepted = true;
  let throwOnInsert = false;
  let notifications = 0;
  const insertion = createLibraryInsert({
    readVideoDuration,
    copy: (input) => {
      requests.push(input);
      const pending = deferred();
      copies.push(pending);
      return pending.promise;
    },
    onInsert: (...args) => {
      inserted.push(args);
      if (throwOnInsert) throw new Error("capacity");
      return accepted;
    },
    notify: () => {
      notifications += 1;
    },
  });
  insertion.sync(scope);
  return {
    insertion,
    requests,
    copies,
    inserted,
    accept: (value: boolean) => {
      accepted = value;
    },
    failInsert: () => {
      throwOnInsert = true;
    },
    notifications: () => notifications,
  };
}

test("copied media uses response identity and mediaType even under an images path", () => {
  assert.deepEqual(libraryCopiedMedia({ ...response, width: 0, height: null }), {
    type: "video",
    media: { id: response.id, url: response.r2Url },
  });
  assert.deepEqual(
    libraryCopiedMedia({ ...response, mediaType: "image", width: 640, height: 480 }),
    {
      type: "image",
      media: { id: response.id, url: response.r2Url, width: 640, height: 480 },
    },
  );
  for (const dimension of [-1, 0, 1.5, Infinity, "800"])
    assert.equal(libraryCopiedMedia({ ...response, width: dimension }).media.width, undefined);
  for (const invalid of [
    { ...response, mediaType: "audio" },
    { ...response, id: "" },
    { ...response, r2Url: "data:image/png;base64,AA" },
  ])
    assert.throws(() => libraryCopiedMedia(invalid), /library.invalidCopy/);
});

test("a synchronous lock permits only one copy and inserts the frozen source title", async () => {
  const f = fixture();
  const clicked = { ...asset };
  const pending = f.insertion.insert(clicked);
  await f.insertion.insert(asset);
  clicked.title = "Changed title";
  assert.equal(f.requests.length, 1);
  assert.equal(f.insertion.snapshot().pendingId, asset.id);
  f.copies[0].resolve(response);
  await pending;
  assert.deepEqual(f.inserted, [
    [
      "video",
      { id: response.id, url: response.r2Url, width: 1920, height: 1080 },
      "Original video",
    ],
  ]);
  assert.deepEqual(f.insertion.snapshot(), { pendingId: null, message: null });
});

test("close, owner, project, and disabled changes invalidate old results permanently", async () => {
  for (const changed of [
    { ...scope, open: false },
    { ...scope, ownerId: "B" },
    { ...scope, projectId: "other" },
    { ...scope, disabled: true },
    { ...scope, ownerId: null },
  ]) {
    const f = fixture();
    const pending = f.insertion.insert(asset);
    f.insertion.sync(changed);
    f.insertion.sync(scope);
    f.copies[0].resolve(response);
    await pending;
    assert.deepEqual(f.inserted, []);
    assert.deepEqual(f.insertion.snapshot(), { pendingId: null, message: null });
  }
});

test("unmount and remount cannot revive a pending response or publish state after disposal", async () => {
  const f = fixture();
  const pending = f.insertion.insert(asset);
  const notifications = f.notifications();
  f.insertion.dispose();
  f.insertion.mount();
  f.copies[0].resolve(response);
  await pending;
  assert.equal(f.notifications(), notifications);
  assert.deepEqual(f.inserted, []);
});

test("an expired operation cannot release or overwrite a newer pending insert", async () => {
  const f = fixture();
  const old = f.insertion.insert(asset);
  f.insertion.sync({ ...scope, open: false });
  f.insertion.sync(scope);
  const fresh = f.insertion.insert({ ...asset, id: "new-source" });
  f.copies[0].reject(new Error("old failure"));
  await old;
  assert.deepEqual(f.insertion.snapshot(), { pendingId: "new-source", message: null });
  assert.deepEqual(f.requests, [
    { assetId: "source", projectId: "project" },
    { assetId: "new-source", projectId: "project" },
  ]);
  f.copies[1].resolve(response);
  await fresh;
  assert.equal(f.inserted.length, 1);
});

test("copy uncertainty has no automatic retry and differs from a completed copy rejected by the canvas", async () => {
  const f = fixture();
  const pending = f.insertion.insert(asset);
  f.copies[0].reject(new Error("response lost"));
  await pending;
  assert.equal(f.requests.length, 1);
  assert.equal(f.insertion.snapshot().message, "library.copyFailed");
  assert.deepEqual(f.inserted, []);
  for (const throws of [false, true]) {
    const refused = fixture();
    refused.accept(false);
    if (throws) refused.failInsert();
    const result = refused.insertion.insert(asset);
    refused.copies[0].resolve(response);
    await result;
    assert.equal(refused.requests.length, 1);
    assert.equal(refused.insertion.snapshot().message, "library.insertRejected");
  }
});

test("an unusable successful copy is reported as copied and never passed to addNode", async () => {
  const f = fixture();
  const pending = f.insertion.insert(asset);
  f.copies[0].resolve({ ...response, mediaType: "unknown" });
  await pending;
  assert.deepEqual(f.inserted, []);
  assert.equal(f.insertion.snapshot().message, "library.invalidCopy");
});

test("current-scope quota and explicit rejections have distinct feedback without retrying", async () => {
  for (const [status, code, expected] of [
    [402, "INSUFFICIENT_STORAGE", "library.storageFull"],
    [403, "FORBIDDEN", "library.copyRejected"],
    [404, "NOT_FOUND", "library.copyRejected"],
    [429, "RATE_LIMITED", "library.copyRejected"],
    [408, undefined, "library.copyFailed"],
    [500, undefined, "library.copyFailed"],
    [503, undefined, "library.copyFailed"],
  ] as const) {
    const f = fixture();
    const pending = f.insertion.insert(asset);
    f.copies[0].reject(Object.assign(new Error("rejected"), { status, code }));
    await pending;
    assert.equal(f.insertion.snapshot().message, expected);
    assert.equal(f.requests.length, 1);
    assert.deepEqual(f.inserted, []);
  }
});

test("quota from an expired account cannot publish feedback after A to B to A", async () => {
  const f = fixture();
  const pending = f.insertion.insert(asset);
  f.insertion.sync({ ...scope, ownerId: "B" });
  f.insertion.sync(scope);
  const notified = f.notifications();
  f.copies[0].reject(
    Object.assign(new Error("quota"), { status: 402, code: "INSUFFICIENT_STORAGE" }),
  );
  await pending;
  assert.deepEqual(f.insertion.snapshot(), { pendingId: null, message: null });
  assert.equal(f.notifications(), notified);
  assert.deepEqual(f.inserted, []);
});

test("inactive, unauthorized, and locked scopes cannot start a storage copy", async () => {
  for (const inactive of [
    { ...scope, open: false },
    { ...scope, ownerId: null },
    { ...scope, disabled: true },
    { ...scope, projectId: "" },
  ]) {
    const f = fixture();
    f.insertion.sync(inactive);
    await f.insertion.insert(asset);
    assert.deepEqual(f.requests, []);
  }
});

test("video library insertion probes the copied URL and keeps fractional reference seconds", async () => {
  const video = Object.assign(new EventTarget(), {
    duration: 5.325,
    preload: "",
    src: "",
    removeAttribute() {},
    load() {},
    remove() {},
  });
  const f = fixture((url) => {
    const result = readNodeFlowVideoDuration(url, () => video as unknown as HTMLVideoElement);
    video.dispatchEvent(new Event("loadedmetadata"));
    return result;
  });
  const pending = f.insertion.insert({ ...asset, duration: 5 });
  f.copies[0].resolve(response);
  await pending;
  assert.equal(video.src, response.r2Url);
  assert.equal(video.preload, "metadata");
  assert.equal((f.inserted[0][1] as { duration: number }).duration, 5.325);
});

test("a failed video probe leaves duration unknown and a project change cancels insertion", async () => {
  for (const switchProject of [false, true]) {
    const f = fixture(async () => {
      if (switchProject) f.insertion.sync({ ...scope, projectId: "other" });
      throw new Error("metadata unavailable");
    });
    const pending = f.insertion.insert({ ...asset, duration: 5 });
    f.copies[0].resolve(response);
    await pending;
    if (switchProject) assert.deepEqual(f.inserted, []);
    else assert.equal((f.inserted[0][1] as { duration?: number }).duration, undefined);
  }
});

test("a drop preserves its canvas position while the project copy resolves", async () => {
  const { insertion, copies, inserted } = fixture();
  const point = { x: 140, y: 260 };
  const pending = insertion.insert(asset, point);
  copies[0].resolve(response);
  await pending;
  assert.deepEqual(inserted[0]?.[3], point);
});
