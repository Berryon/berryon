import assert from "node:assert/strict";
import test from "node:test";
import { createLibraryFolderActions } from "./library-folder-actions";
import { prepareLibraryFolderDownload } from "./library-folder-download";
import { createLibraryFolderReceiptStore } from "./library-folder-receipts";

const source = { id: "00000000-0000-4000-8000-000000000001", name: "Same name" };
const target = { id: "00000000-0000-4000-8000-000000000002", name: "Same name" };
const child = { id: "00000000-0000-4000-8000-000000000003", name: "Child", parentId: source.id };
const other = { id: "00000000-0000-4000-8000-000000000004", name: "Other" };
const folders = [source, target, child, other];
const scope = { ownerId: "A", scopeKey: "opening", disabled: false };
function storage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}
function fixture(saved = storage()) {
  const requests: {
    kind: string;
    input: unknown;
    resolve: (value: never) => void;
    reject: (error: unknown) => void;
  }[] = [];
  const copied: string[][] = [];
  const settled: string[] = [];
  const downloads: string[] = [];
  const receipts = createLibraryFolderReceiptStore(() => saved);
  const actions = createLibraryFolderActions({
    copy: (input) =>
      new Promise((resolve, reject) => requests.push({ kind: "copy", input, resolve, reject })),
    remove: (input) =>
      new Promise((resolve, reject) => requests.push({ kind: "delete", input, resolve, reject })),
    download: () =>
      new Promise((resolve, reject) =>
        requests.push({ kind: "download", input: null, resolve, reject }),
      ),
    onDownload: (file) => downloads.push(file.fileName),
    onCopied: (id, parentId) => copied.push([id, parentId]),
    onSettled: (ownerId) => settled.push(ownerId),
    notify: () => {},
    receipts,
  });
  actions.sync(scope);
  return { saved, receipts, actions, requests, copied, settled, downloads };
}
const complete = (request: ReturnType<typeof fixture>["requests"][number], value: unknown) =>
  request.resolve(value as never);

test("copy requires a selected real destination, rejects self/descendants, and allows matching names", async () => {
  const f = fixture();
  f.actions.begin("copy", source);
  for (const id of [undefined, source.id, child.id, "missing"]) await f.actions.submit(id, folders);
  assert.equal(f.requests.length, 0);
  const pending = f.actions.submit(target.id, folders);
  const input = f.requests[0]!.input;
  assert.deepEqual(input, {
    folderId: source.id,
    parentId: target.id,
    copyId: f.receipts.read("A")?.id,
  });
  assert.equal(f.actions.cancel(), false);
  complete(f.requests[0]!, { folder: { ...source, id: other.id } });
  await pending;
  assert.deepEqual(f.copied, [[other.id, target.id]]);
  assert.equal(f.receipts.read("A"), null);
  assert.equal(f.actions.snapshot().state, null);
});

test("unknown copy persists before sending and replay across reload uses the same ID and fixed target", async () => {
  const first = fixture();
  first.actions.begin("copy", source);
  const pending = first.actions.submit(target.id, folders);
  const receipt = first.receipts.read("A");
  assert.equal(receipt?.action, "copy");
  first.requests[0]!.reject(new Error("response lost"));
  await pending;
  assert.equal(first.actions.snapshot().state?.uncertain, true);
  first.actions.cancel();
  first.actions.dispose();
  const reopened = fixture(first.saved);
  assert.equal(reopened.actions.begin("copy", source), false);
  assert.equal(reopened.actions.resume(), true);
  await reopened.actions.submit(other.id, folders);
  assert.equal(reopened.requests.length, 0);
  // A committed copy can outlive both its source and target in the current folder list.
  const retry = reopened.actions.submit(undefined, []);
  assert.deepEqual(reopened.requests[0]!.input, first.requests[0]!.input);
  complete(reopened.requests[0]!, { folder: { ...source, id: other.id } });
  await retry;
  assert.equal(reopened.receipts.read("A"), null);
});

test("cleanup failure preserves a deletion receipt and retries after its logical tree has disappeared", async () => {
  const first = fixture();
  first.actions.begin("delete", source);
  const pending = first.actions.submit();
  first.requests[0]!.reject(Object.assign(new Error("cleanup pending"), { status: 503 }));
  await pending;
  first.actions.dispose();
  const reopened = fixture(first.saved);
  reopened.actions.resume();
  const retry = reopened.actions.submit();
  assert.deepEqual(reopened.requests[0]!.input, { folderId: source.id });
  complete(reopened.requests[0]!, { deleted: true });
  await retry;
  assert.equal(reopened.receipts.read("A"), null);
  assert.deepEqual(reopened.settled, ["A"]);
});

test("unavailable durable storage prevents mutation requests", async () => {
  const saved = storage();
  saved.setItem = () => {
    throw new Error("quota exceeded");
  };
  for (const action of ["copy", "delete"] as const) {
    const f = fixture(saved);
    f.actions.begin(action, source);
    await f.actions.submit(target.id, folders);
    assert.equal(f.requests.length, 0);
    assert.equal(f.actions.snapshot().state?.message, "library.folderOperations.storageRequired");
  }
});

test("a definitive initial rejection clears the receipt but a rejection after an unknown result keeps it", async () => {
  for (const priorUnknown of [false, true]) {
    const f = fixture();
    f.actions.begin("copy", source);
    let pending = f.actions.submit(target.id, folders);
    if (priorUnknown) {
      f.requests[0]!.reject(new Error("timeout"));
      await pending;
      pending = f.actions.submit(target.id, folders);
    }
    f.requests.at(-1)!.reject(Object.assign(new Error("forbidden"), { status: 403 }));
    await pending;
    assert.equal(!!f.receipts.read("A"), priorUnknown);
  }
});

test("owner switches, disable/re-enable and unmount never apply late UI; settled invalidation retains original owner", async () => {
  for (const transition of ["owner", "disabled", "unmount"]) {
    const f = fixture();
    f.actions.begin("copy", source);
    const pending = f.actions.submit(target.id, folders);
    if (transition === "owner") f.actions.sync({ ...scope, ownerId: "B" });
    else if (transition === "disabled") {
      f.actions.sync({ ...scope, disabled: true });
      f.actions.sync(scope);
    } else f.actions.dispose();
    complete(f.requests[0]!, { folder: other });
    await pending;
    assert.deepEqual(f.copied, []);
    assert.deepEqual(f.settled, ["A"]);
    assert.equal(f.receipts.read("A"), null);
  }
});

test("pending copies survive closing with a recoverable receipt before a late response settles", async () => {
  const first = fixture();
  first.actions.begin("copy", source);
  const pending = first.actions.submit(target.id, folders);
  first.actions.dispose();
  const reopened = fixture(first.saved);
  assert.equal(reopened.actions.resume(), true);
  assert.equal(reopened.actions.snapshot().state?.uncertain, true);
  first.requests[0]!.reject(new Error("connection closed"));
  await pending;
  assert.ok(reopened.receipts.read("A"));
});

test("download cancellation and owner switch suppress late browser downloads; failure remains retryable", async () => {
  for (const transition of ["cancel", "owner", "failure"]) {
    const f = fixture();
    f.actions.begin("download", source);
    const pending = f.actions.submit();
    if (transition === "cancel") f.actions.cancel();
    if (transition === "owner") f.actions.sync({ ...scope, ownerId: "B" });
    if (transition === "failure") f.requests[0]!.reject(new Error("network failed"));
    else complete(f.requests[0]!, { blob: new Blob(["late"]), fileName: "late.mp4", fileCount: 1 });
    await pending;
    assert.deepEqual(f.downloads, []);
    if (transition === "failure") {
      const retry = f.actions.submit();
      complete(f.requests[1]!, { blob: new Blob(["ok"]), fileName: "ok.mp4", fileCount: 1 });
      await retry;
      assert.deepEqual(f.downloads, ["ok.mp4"]);
    }
  }
});

test("receipt storage isolates owners, validates input, and never clears another operation", () => {
  const saved = storage();
  const receipts = createLibraryFolderReceiptStore(() => saved);
  const a = {
    version: 1,
    id: crypto.randomUUID(),
    ownerId: "A",
    folder: source,
    action: "delete",
  } as const;
  const b = { ...a, id: crypto.randomUUID(), ownerId: "B" };
  assert.equal(receipts.write(a), true);
  assert.equal(receipts.read("B"), null);
  assert.equal(receipts.write(b), true);
  assert.equal(receipts.clear({ ...a, id: crypto.randomUUID() }), false);
  assert.equal(receipts.clear(a), true);
  assert.deepEqual(receipts.read("B"), b);
  saved.setItem("berryon-library-folder-action:v1:A", JSON.stringify({ ...a, ownerId: "B" }));
  assert.equal(receipts.read("A"), null);
});

test("only COPY_RESULT_DELETED releases an uncertain receipt after a 409", async () => {
  for (const code of ["CONFLICT", "COPY_RESULT_DELETED"]) {
    const f = fixture();
    f.actions.begin("copy", source);
    let pending = f.actions.submit(target.id, folders);
    f.requests[0]!.reject(new Error("timeout after commit"));
    await pending;
    pending = f.actions.submit(target.id, folders);
    f.requests[1]!.reject(Object.assign(new Error("conflict"), { status: 409, code }));
    await pending;
    assert.equal(!!f.receipts.read("A"), code !== "COPY_RESULT_DELETED");
    if (code === "COPY_RESULT_DELETED") {
      assert.equal(
        f.actions.snapshot().state?.message,
        "library.folderOperations.copyResultDeleted",
      );
      f.actions.cancel();
      assert.equal(f.actions.begin("copy", source), true);
    }
  }
});

test("cancelling an in-flight media fetch aborts it and releases the library lock without a download", async () => {
  let started!: () => void;
  const fetching = new Promise<void>((resolve) => {
    started = resolve;
  });
  let downloaded = false;
  const actions = createLibraryFolderActions({
    copy: async () => assert.fail("no copy expected"),
    remove: async () => assert.fail("no deletion expected"),
    download: (folder, signal) =>
      prepareLibraryFolderDownload({
        folderName: folder.name,
        assets: [
          { id: "asset", type: "video", title: "Video", r2Url: "https://example.test/video.mp4" },
        ],
        signal,
        fetchBlob: (_url, fetchSignal) =>
          new Promise((_resolve, reject) => {
            fetchSignal.addEventListener("abort", () => reject(fetchSignal.reason), { once: true });
            started();
          }),
      }),
    onDownload: () => {
      downloaded = true;
    },
    onCopied: () => {},
    onSettled: () => {},
    notify: () => {},
    receipts: createLibraryFolderReceiptStore(storage),
  });
  actions.sync(scope);
  actions.begin("download", source);
  const pending = actions.submit();
  await fetching;
  assert.equal(actions.snapshot().busy, true);
  actions.cancel();
  await pending;
  assert.equal(actions.snapshot().busy, false);
  assert.equal(downloaded, false);
});

test("two openings confirming the same saved copy clear its receipt idempotently", async () => {
  const first = fixture();
  first.actions.begin("copy", source);
  const original = first.actions.submit(target.id, folders);
  first.actions.dispose();
  const reopened = fixture(first.saved);
  assert.equal(reopened.actions.resume(), true);
  const replay = reopened.actions.submit(undefined, []);
  assert.deepEqual(reopened.requests[0]!.input, first.requests[0]!.input);
  complete(first.requests[0]!, { folder: other });
  await original;
  assert.equal(first.receipts.read("A"), null);
  complete(reopened.requests[0]!, { folder: other });
  await replay;
  assert.equal(reopened.actions.snapshot().state, null);
  assert.equal(reopened.actions.snapshot().receipt, null);
  assert.deepEqual(reopened.copied, [[other.id, target.id]]);
});

test("receipt cleanup distinguishes explicit absence from unreadable or invalid storage", () => {
  const saved = storage();
  const receipts = createLibraryFolderReceiptStore(() => saved);
  const receipt = {
    version: 1,
    id: crypto.randomUUID(),
    ownerId: "A",
    folder: source,
    action: "delete",
  } as const;
  assert.equal(receipts.clear(receipt), true);
  saved.setItem("berryon-library-folder-action:v1:A", "{}");
  assert.equal(receipts.clear(receipt), false);
  saved.getItem = () => {
    throw new Error("storage denied");
  };
  assert.equal(receipts.clear(receipt), false);
});
