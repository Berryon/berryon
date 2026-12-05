import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

// Execute the actual component handlers with isolated hooks and API stubs. No DOM or network.
type Value = any;
const code = transformSync(
  readFileSync(new URL("./layerize-interactive-tool.tsx", import.meta.url), "utf8"),
  { loader: "tsx", format: "cjs", jsx: "automatic", target: "es2022" },
).code;
const clientCode = transformSync(
  readFileSync(new URL("../../lib/marketing-tool-client.ts", import.meta.url), "utf8"),
  { loader: "tsx", format: "cjs", target: "es2022" },
).code;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function harness(signedIn = false, strictEffects = false) {
  const slots: Value[] = [];
  let cursor = 0;
  let dirty = false;
  let tree: Value;
  const effects: (() => void)[] = [];
  const uploads: File[] = [];
  const revokedPreviews: string[] = [];
  const runs: string[] = [];
  const cancels: string[] = [];
  const events: string[] = [];
  const analytics = {
    trackMarketingToolEvent: (name: string) => events.push(name),
    trackResultReady: (task: Value) => {
      if (task.status === "succeeded") events.push("marketing_tool_generate_result");
    },
  };
  const storage = new Map<string, string>();
  const state = {
    promptPurchase: async () => false,
    offer: { userChargeCap: 32, complimentaryAvailable: false },
    currentUserId: "test-user",
    getOffer: async (): Promise<Value> => state.offer,
    signedIn,
    cancel: async (id: string): Promise<Value> => ({ id, status: "cancelled" }),
    upload: async (_file: File) => "uploaded.png",
    run: async (_url: string): Promise<Value> => ({ task: { id: "task-1", status: "queued" } }),
    getSession: async (): Promise<Value> => ({ data: { session: {}, user: { id: "test-user" } } }),
    restored: async (_id: string): Promise<Value> => null,
    pollStarts: 0,
    onTask: (_task: Value) => {},
    readReference: async (file: File): Promise<Value> => ({
      file,
      fileName: file.name,
      previewUrl: `blob:${file.name}`,
      error: null,
    }),
  };
  const hooks = {
    useState(initial: Value) {
      const index = cursor++;
      slots[index] ??= { value: initial };
      return [
        slots[index].value,
        (value: Value) => {
          slots[index].value = typeof value === "function" ? value(slots[index].value) : value;
          dirty = true;
        },
      ];
    },
    useRef(initial: Value) {
      const index = cursor++;
      slots[index] ??= { current: initial };
      return slots[index];
    },
    useCallback(callback: Value, deps: Value[]) {
      const index = cursor++;
      if (!slots[index] || deps.some((dep, i) => !Object.is(dep, slots[index].deps[i]))) {
        slots[index] = { deps, callback };
      }
      return slots[index].callback;
    },
    useEffect(callback: Value, deps: Value[]) {
      const index = cursor++;
      const previous = slots[index];
      if (previous && deps.every((dep, i) => Object.is(dep, previous.deps[i]))) return;
      slots[index] = { deps };
      effects.push(() => {
        previous?.cleanup?.();
        slots[index].cleanup = callback();
        if (strictEffects && !previous) {
          slots[index].cleanup?.();
          slots[index].cleanup = callback();
        }
      });
    },
  };
  const clients = {
    cancelMarketingToolTask: (id: string) => {
      cancels.push(id);
      return state.cancel(id);
    },
    getMarketingLayerResults: () => [],
    getMarketingLayerizeOffer: () => state.getOffer(),
    getMarketingToolTask: (id: string) => state.restored(id),
    uploadMarketingToolImage: (file: File) => {
      uploads.push(file);
      return state.upload(file);
    },
    runMarketingLayerize: (url: string) => {
      runs.push(url);
      return state.run(url);
    },
  };
  const jsx = (type: Value, props: Value) => ({ type, props });
  const module = { exports: {} as Value };
  runInNewContext(code, {
    Error,
    module,
    URL: { revokeObjectURL: (url: string) => revokedPreviews.push(url) },
    URLSearchParams,
    window: {
      location: { search: "" },
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    },
    require(name: string) {
      if (name.endsWith("/useMarketingToolAnalytics"))
        return {
          useMarketingToolAnalytics: (context: Value) => {
            assert.equal(context.locale, "en");
            return analytics;
          },
        };
      if (name === "react") return hooks;
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
      if (name === "@/lib/first-purchase")
        return { promptFirstPurchase: () => state.promptPurchase() };
      if (name === "@/lib/api") return { ApiError: Error };
      if (name === "@/lib/auth-client")
        return {
          authClient: { getSession: () => state.getSession() },
          getCurrentUserId: () => state.currentUserId,
          useSession: () => ({
            data: state.signedIn ? { user: { id: "test-user" } } : null,
            isPending: false,
            refetch: async () => {},
          }),
        };
      if (name === "@/hooks/use-task-cancellable") {
        const isTaskCancellable = (task: Value) =>
          task?.status === "queued" ||
          (task?.status === "running" &&
            Boolean(task.startedAt) &&
            Date.now() - Date.parse(task.startedAt) >= 3 * 60 * 1000);
        return {
          isTaskCancellable,
          useTaskCancellable: (task: Value) =>
            task?.status === "running" && isTaskCancellable(task),
        };
      }
      if (name === "@/lib/marketing-tool-client") return clients;
      if (name === "@/lib/layerize-draft")
        return {
          applyLayerizeDraft: (layers: Value) => layers,
          clearLayerizeDraft: () => {},
          readLayerizeDraft: () => null,
          updateLayerizeDraft: (_taskId: string, _current: Value, patch: Value) => ({
            version: 1,
            taskId: "task-1",
            layers: [patch],
          }),
          writeLayerizeDraft: () => {},
        };
      if (name === "@/lib/poll-task")
        return {
          pollTask: (_get: Value, onTask: Value) => {
            state.pollStarts += 1;
            state.onTask = onTask;
            return () => {
              state.onTask = () => {};
            };
          },
        };
      if (name.endsWith("/components"))
        return { componentCopy: { en: { marketingToolRunner: { auth: {} } } } };
      if (name.endsWith("/layerize-interactive"))
        return {
          layerizeInteractiveCopy: {
            en: {
              model: "Model",
              seedream: "Seedream",
              seedreamBilling: "Seedream billing",
              bria: "Bria",
              briaBilling: "Bria billing",
              textMode: "Text mode",
              font: "Font",
              fontHint: "Font hint",
              svg: "SVG",
              svgHint: "SVG hint",
              taskCreateFailed: "The task could not be created.",
              taskFailed: "The layer separation did not finish.",
              taskCancelled: "The task was cancelled.",
              refreshFailed: "Could not refresh the task.",
              startFailed: "We could not start the layer separation.",
              cancelFailed: "The task could not be cancelled.",
              canvasFailed: "Could not open the canvas.",
              referenceReadFailed: "Read failed",
              referenceTooLarge: "Too large",
              referenceTypeUnsupported: "Unsupported",
              checkingOffer: "Checking offer",
              firstFree: "First free",
              layersCharged: "Charged by layers",
              paidDetail: "Paid {credits}",
              split: "Split",
              signIn: "Sign in",
              uploading: "Uploading",
              separating: "Separating",
              retry: "Retry",
              categoryTitle: "Category",
              modelTitle: "Model",
              categoryBody: "Category body",
              modelBody: "{model} body",
              eyebrowCategory: "Category eyebrow",
              eyebrowModel: "Model eyebrow",
              saveFailed: "Save failed",
            },
          },
        };
      if (name.endsWith("/marketing-tool-reference-image"))
        return {
          readReferenceImageFile: (file: File) => state.readReference(file),
        };
      return new Proxy({}, { get: (_target, property) => property });
    },
  });
  const render = () => {
    let iterations = 0;
    do {
      assert.ok(iterations++ < 30, "render loop");
      dirty = false;
      cursor = 0;
      tree = module.exports.LayerizeInteractiveTool({});
      for (const effect of effects.splice(0)) effect();
    } while (dirty);
  };
  function find(type: string, node = tree): Value {
    if (!node || typeof node !== "object") return null;
    if (node.type === type) return node.props;
    for (const child of [node.props?.children].flat(Number.POSITIVE_INFINITY)) {
      const result = find(type, child ?? null);
      if (result) return result;
    }
    return null;
  }
  render();
  return {
    state,
    uploads,
    revokedPreviews,
    runs,
    cancels,
    events,
    storage,
    render,
    find,
    file: new File(["image"], "input.png", { type: "image/png" }),
    async select(file: File) {
      await find("LayerizeUploadPanel").onFileChange(file);
      render();
    },
    click() {
      find("button").onClick();
    },
    unmount() {
      for (const slot of slots) slot?.cleanup?.();
    },
    async settle() {
      for (let i = 0; i < 12; i++) {
        await Promise.resolve();
        render();
      }
    },
  };
}

test("the first-use promotion stops before upload and unlocks only an explicit retry", async () => {
  const h = harness(true);
  const profile = deferred<boolean>();
  let checks = 0;
  h.state.promptPurchase = () => {
    checks++;
    return profile.promise;
  };
  await h.select(h.file);
  h.click();
  h.click();
  await h.settle();
  assert.equal(checks, 1);
  assert.equal(h.uploads.length, 0, "loading a profile cannot start an upload");
  profile.resolve(true);
  await h.settle();
  assert.equal(h.uploads.length, 0);
  assert.equal(h.runs.length, 0);
  h.state.promptPurchase = async () => false;
  await h.settle();
  assert.equal(h.uploads.length, 0, "dismissal does not automatically generate");
  h.click();
  await h.settle();
  assert.equal(h.uploads.length, 1);
  assert.equal(h.runs.length, 1);
});

test("a confirmed complimentary Seedream split bypasses the purchase promotion", async () => {
  const h = harness(true);
  h.state.offer.complimentaryAvailable = true;
  h.state.promptPurchase = async () => assert.fail("the confirmed free split must not prompt");
  await h.settle();
  await h.select(h.file);
  h.click();
  await h.settle();
  assert.equal(h.uploads.length, 1);
  assert.equal(h.runs.length, 1);
});

test("a stale complimentary preview cannot bypass the promotion for a chargeable split", async () => {
  const h = harness(true);
  h.state.offer.complimentaryAvailable = true;
  await h.settle();
  h.state.getOffer = async () => ({ userChargeCap: 32, complimentaryAvailable: false });
  let checks = 0;
  h.state.promptPurchase = async () => {
    checks++;
    return true;
  };
  await h.select(h.file);
  h.click();
  await h.settle();
  assert.equal(checks, 1);
  assert.equal(h.uploads.length, 0);
});

test("switching accounts while checking a complimentary offer stops before upload", async () => {
  const h = harness(true);
  await h.settle();
  const offer = deferred<Value>();
  h.state.getOffer = () => offer.promise;
  await h.select(h.file);
  h.click();
  h.state.currentUserId = "different-user";
  offer.resolve({ complimentaryAvailable: true });
  await h.settle();
  assert.equal(h.uploads.length, 0);
  assert.equal(h.runs.length, 0);
});

test("a failed first-use profile request preserves the image and stops upload until retry", async () => {
  const h = harness(true);
  h.state.promptPurchase = async () => {
    throw new Error("profile unavailable");
  };
  await h.select(h.file);
  h.click();
  await h.settle();
  assert.equal(h.uploads.length, 0);
  assert.equal(h.runs.length, 0);
  h.state.promptPurchase = async () => false;
  h.click();
  await h.settle();
  assert.deepEqual(h.uploads, [h.file]);
});

test("in-page authentication retains the File and consumes auto-continue once", async () => {
  const h = harness();
  await h.select(h.file);
  h.click();
  h.render();
  assert.equal(h.find("MarketingAuthModal").open, true);
  assert.equal(h.uploads.length, 0);
  await h.find("MarketingAuthModal").onAuthenticated();
  h.state.signedIn = true;
  await h.settle();
  assert.deepEqual(h.uploads, [h.file]);
  assert.equal(h.runs.length, 1);
  assert.deepEqual(h.events, [
    "marketing_tool_login_required",
    "marketing_tool_authenticated",
    "marketing_tool_generate_submit",
    "marketing_tool_generate_accepted",
  ]);
});

test("closing cancels a late login result and cannot transfer intent to a later image", async () => {
  const h = harness();
  const login = deferred<Value>();
  h.state.getSession = () => login.promise;
  await h.select(h.file);
  h.click();
  h.render();
  const completion = h.find("MarketingAuthModal").onAuthenticated();
  h.find("MarketingAuthModal").onOpenChange(false);
  h.render();
  await h.select(new File(["next"], "next.png"));
  login.resolve({ data: { session: {}, user: { id: "test-user" } } });
  await completion;
  h.state.signedIn = true;
  await h.settle();
  assert.equal(h.uploads.length, 0);
  assert.equal(h.runs.length, 0);
});

test("session changes auto-continue, while unmount cancels pending login and upload continuation", async () => {
  const h = harness();
  await h.select(h.file);
  h.click();
  h.render();
  h.state.signedIn = true;
  await h.settle();
  assert.equal(h.runs.length, 1);
  const left = harness(true);
  const upload = deferred<string>();
  left.state.upload = () => upload.promise;
  await left.select(left.file);
  left.click();
  left.unmount();
  upload.resolve("uploaded.png");
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(left.runs.length, 0);
  const pending = harness();
  await pending.select(pending.file);
  pending.click();
  pending.render();
  const callback = pending.find("MarketingAuthModal").onAuthenticated;
  pending.unmount();
  await callback();
  assert.equal(pending.uploads.length, 0);
});

test("sync guard blocks duplicate clicks and active-task image changes; failed tasks can retry", async () => {
  const h = harness(true);
  await h.select(h.file);
  h.click();
  h.click();
  await h.settle();
  assert.equal(h.runs.length, 1);
  await h.select(new File(["replacement"], "replacement.png"));
  assert.equal(h.find("LayerizeUploadPanel").fileName, "input.png");
  assert.equal(h.find("LayerizeResultPanel").status, "polling");
  assert.equal(h.find("LayerizeResultPanel").canCancel, true);
  h.state.onTask({ id: "task-1", status: "running", startedAt: new Date().toISOString() });
  h.render();
  assert.equal(h.find("LayerizeResultPanel").taskId, "task-1");
  assert.equal(h.find("LayerizeResultPanel").canCancel, false);
  h.state.onTask({
    id: "task-1",
    status: "running",
    startedAt: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
  });
  h.render();
  assert.equal(h.find("LayerizeResultPanel").canCancel, true);
  h.state.onTask({
    cancellationRequestedAt: new Date().toISOString(),
    id: "task-1",
    status: "running",
    startedAt: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
  });
  h.render();
  assert.equal(h.find("LayerizeResultPanel").cancellationRequested, true);
  h.state.onTask({ id: "task-1", status: "failed", errorMessage: "Failed task" });
  h.render();
  assert.equal(h.find("LayerizeUploadPanel").disabled, false);
  h.click();
  await h.settle();
  assert.equal(h.runs.length, 2);
  assert.equal(h.find("LayerizeResultPanel").error, null);
  h.state.onTask({ id: "task-1", status: "succeeded" });
  assert.ok(h.events.includes("marketing_tool_generate_result"));
});

test("upload failure unlocks retry without automatic resubmission", async () => {
  const h = harness(true);
  h.state.upload = async () => {
    throw new Error("Upload failed");
  };
  await h.select(h.file);
  h.click();
  await h.settle();
  assert.equal(h.find("LayerizeResultPanel").status, "failed");
  assert.equal(h.find("LayerizeUploadPanel").disabled, false);
  assert.equal(h.uploads.length, 1);
  assert.ok(h.events.includes("marketing_tool_generate_error"));
  h.state.upload = async () => "uploaded.png";
  h.click();
  await h.settle();
  assert.equal(h.runs.length, 1);
});

test("old authentication completion and close cannot consume a replacement intent", async () => {
  const h = harness();
  const login = deferred<Value>();
  h.state.getSession = () => login.promise;
  await h.select(h.file);
  h.click();
  h.render();
  const oldModal = h.find("MarketingAuthModal");
  const completion = oldModal.onAuthenticated();
  oldModal.onOpenChange(false);
  h.render();
  await h.select(new File(["next"], "next.png"));
  h.click();
  h.render();
  login.resolve({ data: { session: {}, user: { id: "test-user" } } });
  await completion;
  oldModal.onOpenChange(false);
  h.render();
  assert.equal(h.find("MarketingAuthModal").open, true);
  assert.equal(h.uploads.length, 0);
});

test("a late restored task cannot replace a newly submitted task", async () => {
  const h = harness();
  const restored = deferred<Value>();
  h.storage.set("berryon-marketing-tool:seedream-5-pro-layerize:last-task-id", "old-task");
  h.state.restored = () => restored.promise;
  h.state.signedIn = true;
  h.render();
  await h.select(h.file);
  h.click();
  await h.settle();
  restored.resolve({ id: "old-task", status: "failed", errorMessage: "Old failure" });
  await h.settle();
  assert.equal(h.find("LayerizeResultPanel").status, "polling");
  assert.equal(h.find("LayerizeResultPanel").error, null);
});

test("a task response without an id fails immediately and never starts polling", async () => {
  const h = harness(true);
  h.state.run = async () => ({ task: { id: "", status: "queued" } });
  await h.select(h.file);
  h.click();
  await h.settle();
  assert.equal(h.find("LayerizeResultPanel").status, "failed");
  assert.equal(h.find("LayerizeResultPanel").error, "The task could not be created.");
  assert.equal(h.state.pollStarts, 0);
  assert.equal(h.storage.size, 0);
});

test("cancelling applies the returned task, clears persistence, and blocks duplicate requests", async () => {
  const h = harness(true);
  const cancellation = deferred<Value>();
  h.state.cancel = () => cancellation.promise;
  await h.select(h.file);
  h.click();
  await h.settle();
  assert.equal(h.state.pollStarts, 1);
  assert.equal(h.find("LayerizeResultPanel").taskId, "task-1");
  const first = h.find("LayerizeResultPanel").onCancel();
  const second = h.find("LayerizeResultPanel").onCancel();
  assert.deepEqual(h.cancels, ["task-1"]);
  cancellation.resolve({ id: "task-1", status: "cancelled" });
  await Promise.all([first, second]);
  await h.settle();
  assert.equal(h.find("LayerizeResultPanel").status, "failed");
  assert.equal(h.find("LayerizeResultPanel").error, "The task was cancelled.");
  assert.equal(h.find("LayerizeResultPanel").taskId, null);
  assert.equal(h.find("LayerizeUploadPanel").disabled, false);
  assert.equal(h.storage.size, 0);
});

test("a failed cancellation keeps the active task and shows the error", async () => {
  const h = harness(true);
  h.state.cancel = async () => {
    throw new Error("Cancel failed");
  };
  await h.select(h.file);
  h.click();
  await h.settle();
  await h.find("LayerizeResultPanel").onCancel();
  await h.settle();
  assert.deepEqual(h.cancels, ["task-1"]);
  assert.equal(h.find("LayerizeResultPanel").status, "polling");
  assert.equal(h.find("LayerizeResultPanel").taskId, "task-1");
  assert.equal(h.find("LayerizeResultPanel").error, "Cancel failed");
  assert.equal(
    h.storage.get("berryon-marketing-tool:seedream-5-pro-layerize:last-task-id"),
    "task-1",
  );
});

test("a missing restored task clears persistence and remains idle", async () => {
  const h = harness();
  h.storage.set("berryon-marketing-tool:seedream-5-pro-layerize:last-task-id", "missing-task");
  h.state.signedIn = true;
  await h.settle();
  assert.equal(h.storage.size, 0);
  assert.equal(h.find("LayerizeResultPanel").status, "idle");
});

test("Strict Mode effect replay still restores the persisted task", async () => {
  const h = harness(false, true);
  h.storage.set("berryon-marketing-tool:seedream-5-pro-layerize:last-task-id", "restored-task");
  h.state.restored = async () => ({ id: "restored-task", status: "succeeded", results: [] });
  h.state.signedIn = true;
  await h.settle();
  assert.equal(h.find("LayerizeResultPanel").status, "succeeded");
});

test("all marketing task entry points reject an empty task id at the shared client boundary", async () => {
  const invalidResponse = { task: { id: " " } };
  const post = async () => invalidResponse;
  const module = { exports: {} as Value };
  runInNewContext(clientCode, {
    Error,
    module,
    require(name: string) {
      if (name === "@/lib/api") {
        return {
          api: {
            api: {
              "marketing-tools": {
                generate: { $post: post },
                layerize: { $post: post },
                "remove-background": { $post: post },
                upscale: { $post: post },
              },
            },
          },
          unwrap: async (response: Promise<Value>) => response,
        };
      }
      if (name === "@/lib/generation-command-headers") {
        return {
          submitGenerationCommand: (send: (headers: Record<string, string>) => unknown) => send({}),
        };
      }
      return new Proxy({}, { get: (_target, property) => property });
    },
  });

  for (const call of [
    () => module.exports.generateMarketingToolImage({ promptSlug: "test", toolSlug: "test" }),
    () => module.exports.runMarketingToolOperation({ imageUrl: "test.png", operation: "upscale" }),
    () => module.exports.runMarketingLayerize("test.png"),
  ]) {
    await assert.rejects(call, { message: "The task could not be created." });
  }
});

test("omits missing or blank prompt slugs and preserves selected presets in generation requests", async () => {
  let request: Value;
  const module = { exports: {} as Value };
  runInNewContext(clientCode, {
    Error,
    module,
    require(name: string) {
      if (name === "@/lib/api") {
        return {
          api: {
            api: {
              "marketing-tools": {
                generate: {
                  $post: async (input: Value) => {
                    request = input;
                    return { task: { id: "task-1" } };
                  },
                },
              },
            },
          },
          unwrap: async (response: Promise<Value>) => response,
        };
      }
      if (name === "@/lib/generation-command-headers") {
        return {
          submitGenerationCommand: (send: (headers: Record<string, string>) => unknown) => send({}),
        };
      }
      return new Proxy({}, { get: (_target, property) => property });
    },
  });

  const input = {
    toolSlug: "gpt-image-2-5",
    prompt:
      "A giant panda sitting in a bamboo grove at dawn, three-quarter view, mist between the stalks.",
  };
  const expected = {
    ...input,
    model: "gpt-image-2.6-flare",
    aspectRatio: "4:5",
    imageSize: "1K",
    numberOfImages: 1,
    quality: "medium",
  };
  for (const promptSlug of [undefined, "", "   ", "gpt25-ibis"]) {
    await module.exports.generateMarketingToolImage({
      ...input,
      ...(promptSlug === undefined ? {} : { promptSlug }),
    });
    assert.deepEqual(JSON.parse(JSON.stringify(request.json)), {
      ...expected,
      ...(promptSlug?.trim() ? { promptSlug } : {}),
    });
  }
});

test("a late reference read cannot replace the latest selection and releases its preview", async () => {
  const h = harness(true);
  const firstRead = deferred<Value>();
  const secondFile = new File(["second"], "second.png");
  h.state.readReference = async (file) =>
    file === h.file
      ? firstRead.promise
      : { file, fileName: file.name, previewUrl: "blob:second", error: null };
  const firstSelection = h.select(h.file);
  await h.select(secondFile);
  firstRead.resolve({
    file: h.file,
    fileName: h.file.name,
    previewUrl: "blob:first",
    error: null,
  });
  await firstSelection;
  assert.equal(h.find("LayerizeUploadPanel").fileName, "second.png");
  assert.ok(h.revokedPreviews.includes("blob:first"));
});
