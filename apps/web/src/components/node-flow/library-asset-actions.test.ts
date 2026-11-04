import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import {
  createLibraryAssetActions,
  type LibraryAssetActionChange,
  type NodeFlowLibraryAssetAction,
} from "./library-asset-actions";
import type { NodeFlowLibraryAsset } from "./library-types";

const asset: NodeFlowLibraryAsset = {
  id: "asset",
  title: "Original",
  type: "video",
  r2Url: "https://img.berryon.art/original.mp4",
  folderId: null,
  isFavorite: false,
};
const scope = { ownerId: "A", scopeKey: "project:opening-A", disabled: false };
function deferred() {
  let resolve!: (result: unknown) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<unknown>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function fixture() {
  const requests: { action: string; input: unknown }[] = [];
  const pending: ReturnType<typeof deferred>[] = [];
  const changed: (LibraryAssetActionChange | undefined)[] = [];
  let storage = 0;
  let downloads = 0;
  const request = (action: string, input: unknown) => {
    requests.push({ action, input });
    const value = deferred();
    pending.push(value);
    return value.promise;
  };
  const actions = createLibraryAssetActions({
    update: (input) => request("update", input),
    copy: (input) => request("copy", input),
    remove: (input) => request("delete", input),
    download: async (input) => (await request("download", input)) as { success: boolean },
    onChanged: (change) => {
      changed.push(change);
    },
    refreshStorage: () => {
      storage += 1;
    },
    onDownloaded: () => {
      downloads += 1;
    },
    notify: () => {},
  });
  actions.sync(scope);
  return {
    actions,
    requests,
    pending,
    changed,
    storage: () => storage,
    downloads: () => downloads,
  };
}

test("begin locks the whole edit session synchronously and rename freezes source identity", async () => {
  const f = fixture();
  const source = { ...asset };
  assert.equal(f.actions.begin("rename", source), true);
  assert.equal(f.actions.begin("delete", asset), false);
  source.id = "changed-source";
  await f.actions.submit({ title: "  " });
  assert.equal(f.actions.snapshot()?.message, "library.actions.renameInvalid");
  assert.equal(f.requests.length, 0);
  const submitted = f.actions.submit({ title: " Renamed " });
  await f.actions.submit({ title: "Duplicate Enter" });
  assert.deepEqual(f.requests, [
    { action: "update", input: { assetId: "asset", title: "Renamed" } },
  ]);
  f.pending[0].resolve({ id: asset.id, title: "Renamed" });
  await submitted;
  assert.equal(f.actions.snapshot(), null);
  assert.deepEqual(f.changed, [undefined]);
  assert.equal(f.storage(), 0);
});

test("unchanged rename and cancel leave library data alone", async () => {
  const f = fixture();
  f.actions.begin("rename", asset);
  await f.actions.submit({ title: asset.title });
  assert.equal(f.actions.snapshot(), null);
  f.actions.begin("delete", asset);
  f.actions.cancel();
  assert.equal(f.actions.snapshot(), null);
  assert.equal(f.requests.length, 0);
  assert.deepEqual(f.changed, []);
});

test("rename with a lost success response can actually restore the original name", async () => {
  const f = fixture();
  f.actions.begin("rename", asset);
  const renamed = f.actions.submit({ title: "Renamed on server" });
  // The server may have committed the name before its response was lost.
  f.pending[0].reject(new Error("response lost after commit"));
  await renamed;
  assert.equal(f.actions.snapshot()?.uncertain, true);
  assert.equal(f.actions.snapshot()?.asset.title, "Original");
  const restore = f.actions.submit({ title: "Original" });
  assert.deepEqual(f.requests, [
    { action: "update", input: { assetId: asset.id, title: "Renamed on server" } },
    { action: "update", input: { assetId: asset.id, title: "Original" } },
  ]);
  assert.equal(f.actions.snapshot()?.pending, true);
  f.pending[1].resolve({ id: asset.id, title: "Original" });
  await restore;
  assert.equal(f.actions.snapshot(), null);
  assert.deepEqual(f.changed, [undefined, undefined]);
});

test("a later rename rejection does not erase the earlier unconfirmed name change", async () => {
  const f = fixture();
  f.actions.begin("rename", asset);
  const renamed = f.actions.submit({ title: "Renamed on server" });
  f.pending[0].reject(new Error("response lost after commit"));
  await renamed;
  const rejected = f.actions.submit({ title: "Rejected third name" });
  f.pending[1].reject(Object.assign(new Error("forbidden"), { status: 403 }));
  await rejected;
  assert.equal(f.actions.snapshot()?.uncertain, true);
  assert.equal(f.actions.snapshot()?.message, "library.actions.resultUnknown");
  const restore = f.actions.submit({ title: asset.title });
  assert.equal(f.requests.length, 3);
  assert.deepEqual(f.requests[2], {
    action: "update",
    input: { assetId: asset.id, title: asset.title },
  });
  f.pending[2].resolve({ id: asset.id, title: asset.title });
  await restore;
  assert.equal(f.actions.snapshot(), null);
});

test("rename offers cancellation outside the row in normal and error states, disabled only in flight", () => {
  type Element = {
    type: string;
    props: { disabled?: boolean; onClick?: () => void; children: unknown[] };
  };
  const source = readFileSync(
    new URL("./library-asset-action-dialogs.tsx", import.meta.url),
    "utf8",
  );
  const body = source
    .slice(source.indexOf("export function NodeFlowLibraryAssetActionDialogs"))
    .replace("export ", "");
  const render = runInNewContext(
    `${transformSync(body, { loader: "tsx", jsxFactory: "element" }).code}; NodeFlowLibraryAssetActionDialogs`,
    {
      useTranslation: () => ({ t: (key: string) => key }),
      Button: "button",
      element: (type: string, props: Record<string, unknown>, ...children: unknown[]) => ({
        type,
        props: { ...props, children },
      }),
    },
  ) as (props: { actions: unknown }) => Element;
  for (const message of [null, "library.actions.renameInvalid", "library.actions.resultUnknown"]) {
    for (const pending of [false, true]) {
      const f = fixture();
      f.actions.begin("rename", asset);
      const state = {
        ...f.actions.snapshot(),
        pending,
        message,
        uncertain: message === "library.actions.resultUnknown",
      };
      const output = render({ actions: { state, cancel: f.actions.cancel } });
      const cancel = output.props.children.find(
        (child) => child && typeof child === "object" && (child as Element).type === "button",
      ) as Element | undefined;
      assert.ok(cancel);
      assert.equal(cancel.props.disabled, pending);
      if (!pending) {
        cancel.props.onClick?.();
        assert.equal(f.actions.snapshot(), null);
      }
    }
  }
});

test("folder actions require explicit selection and preserve null as Others", async () => {
  for (const action of ["move", "duplicate"] as const) {
    const f = fixture();
    f.actions.begin(action, asset);
    await f.actions.submit();
    assert.equal(f.requests.length, 0);
    const submitted = f.actions.submit({ folderId: null });
    const input = f.requests[0].input as { folderId: unknown; copyId?: string };
    assert.equal(input.folderId, null);
    if (action === "duplicate") assert.match(input.copyId!, /^[0-9a-f-]{36}$/);
    f.pending[0].resolve({ id: "new-copy", folderId: null });
    await submitted;
    assert.deepEqual(f.changed, [{ folderId: null }]);
    assert.equal(f.storage(), action === "duplicate" ? 1 : 0);
  }
});

test("uncertain copy retries preserve copyId and destination without automatic retry", async () => {
  const f = fixture();
  f.actions.begin("duplicate", asset);
  const first = f.actions.submit({ folderId: "folder" });
  f.pending[0].reject(new Error("network timeout"));
  await first;
  assert.equal(f.requests.length, 1);
  assert.equal(f.actions.snapshot()?.uncertain, true);
  assert.equal(f.actions.snapshot()?.message, "library.actions.resultUnknown");
  assert.deepEqual(f.changed, [undefined]);
  await f.actions.submit({ folderId: null });
  assert.equal(f.requests.length, 1);
  assert.equal(f.actions.snapshot()?.message, "library.actions.copyRetrySameFolder");
  const retry = f.actions.submit({ folderId: "folder" });
  assert.deepEqual(f.requests[1].input, f.requests[0].input);
  f.pending[1].resolve({ id: "copy", folderId: "folder" });
  await retry;
  assert.deepEqual(f.changed, [undefined, { folderId: "folder" }]);
  f.actions.begin("duplicate", asset);
  const another = f.actions.submit({ folderId: "folder" });
  assert.notDeepEqual(f.requests[2].input, f.requests[0].input);
  f.pending[2].resolve({ id: "another" });
  await another;
});

test("a copy rejection after an unknown result retains the original receipt identity", async () => {
  const f = fixture();
  f.actions.begin("duplicate", asset);
  const first = f.actions.submit({ folderId: "folder" });
  f.pending[0].reject(new Error("response lost"));
  await first;
  const rejected = f.actions.submit({ folderId: "folder" });
  f.pending[1].reject(Object.assign(new Error("forbidden"), { status: 403 }));
  await rejected;
  assert.equal(f.actions.snapshot()?.uncertain, true);
  const retry = f.actions.submit({ folderId: "folder" });
  assert.equal(f.requests.length, 3);
  assert.deepEqual(f.requests[1].input, f.requests[0].input);
  assert.deepEqual(f.requests[2].input, f.requests[0].input);
  f.pending[2].resolve({ id: "copy" });
  await retry;
  assert.equal(f.actions.snapshot(), null);
});

test("definite quota rejection permits a new confirmation without false refresh or success", async () => {
  const f = fixture();
  f.actions.begin("duplicate", asset);
  const first = f.actions.submit({ folderId: null });
  f.pending[0].reject(
    Object.assign(new Error("quota"), { status: 402, code: "INSUFFICIENT_STORAGE" }),
  );
  await first;
  assert.equal(f.actions.snapshot()?.message, "library.storageFull");
  assert.equal(f.actions.snapshot()?.uncertain, false);
  assert.deepEqual(f.changed, []);
  assert.equal(f.storage(), 0);
  const next = f.actions.submit({ folderId: null });
  assert.notDeepEqual(f.requests[1].input, f.requests[0].input);
  f.pending[1].resolve({ id: "copy" });
  await next;
});

test("scope changes and A to B to A prevent old responses, errors, and refreshes", async () => {
  for (const next of [
    { ...scope, ownerId: "B" },
    { ...scope, scopeKey: "other-project" },
    { ...scope, disabled: true },
  ]) {
    for (const fail of [false, true]) {
      const f = fixture();
      f.actions.begin("duplicate", asset);
      const submitted = f.actions.submit({ folderId: null });
      f.actions.sync(next);
      f.actions.sync(scope);
      if (fail) f.pending[0].reject(new Error("stale response"));
      else f.pending[0].resolve({ id: "copy" });
      await submitted;
      assert.equal(f.actions.snapshot(), null);
      assert.deepEqual(f.changed, []);
      assert.equal(f.storage(), 0);
    }
  }
});

test("unmounted operations cannot overwrite a newer edit", async () => {
  const f = fixture();
  f.actions.begin("move", asset);
  const old = f.actions.submit({ folderId: "old" });
  f.actions.dispose();
  f.actions.mount();
  assert.equal(f.actions.begin("rename", asset), true);
  const freshId = f.actions.snapshot()?.id;
  f.pending[0].resolve({ folderId: "old" });
  await old;
  assert.equal(f.actions.snapshot()?.id, freshId);
  assert.deepEqual(f.changed, []);
});

test("cancel cannot release an in-flight request's lock", async () => {
  const f = fixture();
  f.actions.begin("duplicate", asset);
  const submitted = f.actions.submit({ folderId: null });
  const id = f.actions.snapshot()?.id;
  f.actions.cancel();
  assert.equal(f.actions.snapshot()?.id, id);
  assert.equal(f.actions.snapshot()?.pending, true);
  assert.equal(f.actions.begin("rename", asset), false);
  f.pending[0].resolve({ id: "copy" });
  await submitted;
  assert.equal(f.actions.snapshot(), null);
  assert.equal(f.actions.begin("rename", asset), true);
});

test("delete refreshes storage only on success and remains retryable after an unknown result", async () => {
  const f = fixture();
  f.actions.begin("delete", asset);
  const first = f.actions.submit();
  assert.deepEqual(f.requests[0], { action: "delete", input: { assetIds: [asset.id] } });
  f.pending[0].reject(Object.assign(new Error("storage failure"), { status: 503 }));
  await first;
  assert.equal(f.actions.snapshot()?.uncertain, true);
  assert.deepEqual(f.changed, [undefined]);
  const retry = f.actions.submit();
  f.pending[1].resolve({ deleted: 0 });
  await retry;
  assert.equal(f.actions.snapshot(), null);
  assert.equal(f.storage(), 2);
});

test("download result is checked, failure can retry, and stale success has no toast", async () => {
  const f = fixture();
  f.actions.begin("download", asset);
  const first = f.actions.submit();
  f.pending[0].resolve({ success: false });
  await first;
  assert.equal(f.actions.snapshot()?.message, "library.actions.downloadFailed");
  assert.equal(f.downloads(), 0);
  const retry = f.actions.submit();
  f.pending[1].resolve({ success: true });
  await retry;
  assert.equal(f.downloads(), 1);
  assert.deepEqual(f.changed, []);
  f.actions.begin("download", asset);
  const stale = f.actions.submit();
  f.actions.dispose();
  f.pending[2].resolve({ success: true });
  await stale;
  assert.equal(f.downloads(), 1);
});

test("disabled or missing-owner sessions cannot open any action", () => {
  for (const inactive of [
    { ...scope, disabled: true },
    { ...scope, ownerId: "" },
  ]) {
    for (const action of [
      "rename",
      "move",
      "duplicate",
      "download",
      "delete",
    ] as NodeFlowLibraryAssetAction[]) {
      const f = fixture();
      f.actions.sync(inactive);
      assert.equal(f.actions.begin(action, asset), false);
      assert.equal(f.actions.snapshot(), null);
    }
  }
});
