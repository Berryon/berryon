import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import * as shared from "@repo/shared";
import { transformSync } from "esbuild";
import { getMagi2Copy } from "../../data/locales/magi-2";
import { modelGeneratorCopy } from "./marketing-model-generator-copy";

type Value = any;

type Deferred<T> = {
  promise: Promise<T>;
  reject: (error: unknown) => void;
  resolve: (value: T) => void;
};

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, reject, resolve };
}

class TestApiError extends Error {
  code?: string;
  status?: number;
  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const webSrcDir = path.resolve(currentDir, "../../../src");
const moduleCache = new Map<string, Value>();

function resolveLocalPath(fromDir: string, specifier: string): string {
  const base = specifier.startsWith("@/")
    ? path.resolve(webSrcDir, specifier.slice(2))
    : path.resolve(fromDir, specifier);
  for (const candidate of [base, `${base}.tsx`, `${base}.ts`]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`Could not resolve ${specifier} from ${fromDir}`);
}

function loadTsModule(filePath: string, requireModule: (specifier: string, dir: string) => Value) {
  if (moduleCache.has(filePath)) return moduleCache.get(filePath);
  const source = fs.readFileSync(filePath, "utf8");
  if (filePath.endsWith(".json")) {
    const parsed = JSON.parse(source);
    moduleCache.set(filePath, parsed);
    return parsed;
  }
  const { code: outputText } = transformSync(source, {
    format: "cjs",
    jsx: "automatic",
    loader: filePath.endsWith(".tsx") ? "tsx" : "ts",
    target: "es2022",
  });
  const mod = { exports: {} as Value };
  moduleCache.set(filePath, mod.exports);
  const dir = path.dirname(filePath);
  const fn = vm.runInThisContext(`(function(require, module, exports){${outputText}\n})`, {
    filename: filePath,
  });
  fn((specifier: string) => requireModule(specifier, dir), mod, mod.exports);
  moduleCache.set(filePath, mod.exports);
  return mod.exports;
}

function findNode(node: Value, predicate: (entry: Value) => boolean): Value {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findNode(item, predicate);
      if (found) return found;
    }
    return null;
  }
  if (typeof node.type === "function") {
    return findNode(node.type(node.props ?? {}), predicate);
  }
  if (predicate(node)) return node;
  return findNode(node.props?.children, predicate);
}

const RealURL = globalThis.URL;

function createHarness() {
  moduleCache.clear();
  const storage = new Map<string, string>();
  let uploadSeq = 0;
  let blobSeq = 0;
  class TestURL extends RealURL {
    static createObjectURL = () => `blob:test-${++blobSeq}`;
    static revokeObjectURL = () => {};
  }
  (globalThis as Value).URL = TestURL;
  (globalThis as Value).window = {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      removeItem: (key: string) => storage.delete(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    },
    location: { href: "https://berryon.ai/magi-2" },
    requestAnimationFrame: (cb: () => void) => cb(),
    setTimeout: () => 1,
  };

  const slots: Array<{ deps?: unknown[]; value: Value; cleanup?: (() => void) | undefined }> = [];
  let cursor = 0;
  let effects: Array<() => void> = [];
  const postCalls: Array<{ body: Value; headers: Record<string, string> }> = [];
  let nextPost: Deferred<{ task: Value }> = createDeferred();
  let pollCallbacks: {
    fetcher: () => Promise<Value>;
    onUpdate: (task: Value) => void;
    onError: (err: unknown) => void;
  } | null = null;
  let currentPollTask: Value = null;

  const reactHooks = {
    useCallback: (fn: Value) => fn,
    useEffect: (effect: () => undefined | (() => void), deps?: unknown[]) => {
      const index = cursor++;
      const prev = slots[index];
      const changed =
        !prev || !deps || !prev.deps || deps.some((dep, i) => !Object.is(dep, prev.deps?.[i]));
      if (changed) {
        slots[index] = { deps, value: effect, cleanup: prev?.cleanup };
        effects.push(() => {
          prev?.cleanup?.();
          const cleanup = effect();
          slots[index].cleanup = typeof cleanup === "function" ? cleanup : undefined;
        });
      }
    },
    useEffectEvent: (fn: Value) => fn,
    useId: () => "test-id",
    useRef: (initial: Value) => {
      const index = cursor++;
      if (!slots[index]) slots[index] = { value: { current: initial } };
      return slots[index].value;
    },
    useState: (initial: Value) => {
      const index = cursor++;
      if (!slots[index]) {
        slots[index] = { value: typeof initial === "function" ? initial() : initial };
      }
      return [
        slots[index].value,
        (next: Value) => {
          slots[index].value = typeof next === "function" ? next(slots[index].value) : next;
        },
      ];
    },
  };

  const jsx = (type: Value, props: Value) => ({ type, props });
  const requireModule = (specifier: string, dir: string): Value => {
    if (specifier === "@repo/shared") return shared;
    if (specifier === "@phosphor-icons/react") {
      return new Proxy(
        {},
        {
          get: (_target, prop) => String(prop),
        },
      );
    }
    if (specifier === "react") return reactHooks;
    if (specifier === "react/jsx-runtime") return { Fragment: "Fragment", jsx, jsxs: jsx };
    if (specifier === "@/components/common/berryon-loader")
      return { BerryonLoader: "BerryonLoader" };
    if (specifier === "@/components/common/cdn-image") return { CdnImage: "img" };
    if (specifier === "@/components/ui/button") return { Button: "button" };
    if (specifier === "@/components/ui/marketing-select") return { MarketingSelect: "select" };
    if (specifier === "@/components/ui/switch") return { Switch: "switch" };
    if (specifier.endsWith("/marketing-assets")) return { marketingAssetUrl: (p: string) => p };
    if (specifier === "@/lib/auth-client") {
      return {
        useSession: () => ({
          data: { user: { id: "user-1" } },
          isPending: false,
          refetch: async () => {},
        }),
      };
    }
    if (specifier === "@/lib/first-purchase") {
      return { promptFirstPurchase: async () => false };
    }
    if (specifier === "@/lib/generation-command-headers") {
      return {
        submitGenerationCommand: async (
          send: (headers: Record<string, string>) => Promise<Value>,
          key: string,
        ) => send({ "Idempotency-Key": key }),
      };
    }
    if (specifier === "@/lib/api") {
      return {
        ApiError: TestApiError,
        api: {
          api: {
            "marketing-tools": {
              video: {
                $post: (payload: { json: Value }, init: { headers: Record<string, string> }) => {
                  postCalls.push({ body: payload.json, headers: init.headers });
                  return nextPost.promise;
                },
              },
            },
          },
        },
        unwrap: async (promise: Promise<Value>) => promise,
      };
    }
    if (specifier === "@/lib/marketing-tool-client") {
      return {
        getMarketingToolTask: async () => currentPollTask,
        uploadMarketingReferenceMedia: async () => `https://img.berryon.ai/ref-${++uploadSeq}.mp4`,
        uploadMarketingToolImage: async () => `https://img.berryon.ai/ref-${++uploadSeq}.png`,
      };
    }
    if (specifier === "@/lib/poll-task") {
      return {
        pollTask: (
          fetcher: () => Promise<Value>,
          onUpdate: (task: Value) => void,
          onError: (err: unknown) => void,
        ) => {
          pollCallbacks = { fetcher, onUpdate, onError };
          return () => {
            pollCallbacks = null;
          };
        },
      };
    }
    if (specifier.endsWith("/MarketingAuthModal")) {
      return { MarketingAuthModal: "MarketingAuthModal" };
    }
    if (specifier.endsWith("/locales/account")) {
      return { accountCopy: { en: { buyCredits: "Buy credits" } } };
    }
    if (specifier.endsWith("/locales/components")) {
      return { componentCopy: { en: { marketingToolRunner: { auth: {}, referenceUpload: {} } } } };
    }
    if (specifier.endsWith("/locales/layerize-upload")) {
      return { layerizeUploadCopy: { en: { remove: "Remove" } } };
    }
    if (specifier.endsWith("/marketing-model-generator-copy")) {
      return { modelGeneratorCopy };
    }
    return loadTsModule(resolveLocalPath(dir, specifier), requireModule);
  };

  const { MarketingVideoGenerator } = loadTsModule(
    path.join(currentDir, "MarketingVideoGenerator.tsx"),
    requireModule,
  );
  const copy = getMagi2Copy("en");
  let tree: Value = null;

  const render = () => {
    cursor = 0;
    effects = [];
    tree = MarketingVideoGenerator({
      initialPrompt: "A paper boat drifting down a rain-soaked cobblestone street",
      locale: "en",
      magi2Copy: copy.generator,
      modelIds: ["magi-2"],
      slug: "magi-2",
      title: copy.generator.generatorTitle,
    });
    const pendingEffects = effects;
    effects = [];
    for (const run of pendingEffects) run();
    return tree;
  };

  const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
    render();
  };

  return {
    get form() {
      return findNode(tree, (n) => n.type === "form");
    },
    get submitButton() {
      return findNode(tree, (n) => n.type === "button" && n.props?.type === "submit");
    },
    get statusNode() {
      return findNode(tree, (n) => n.props?.["data-testid"] === "magi-2-status");
    },
    get errorNode() {
      return findNode(tree, (n) => n.props?.role === "alert");
    },
    get videoNode() {
      return findNode(tree, (n) => n.type === "video");
    },
    findByTestId(testId: string) {
      return findNode(tree, (n) => n.props?.["data-testid"] === testId);
    },
    findAll(predicate: (entry: Value) => boolean) {
      const results: Value[] = [];
      const walk = (node: Value) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) {
          for (const item of node) walk(item);
          return;
        }
        if (typeof node.type === "function") {
          walk(node.type(node.props ?? {}));
          return;
        }
        if (predicate(node)) results.push(node);
        walk(node.props?.children);
      };
      walk(tree);
      return results;
    },
    postCalls,
    render,
    flush,
    resetNextPost() {
      nextPost = createDeferred();
      return nextPost;
    },
    get nextPost() {
      return nextPost;
    },
    async deliverPoll(task: Value) {
      currentPollTask = task;
      assert.ok(pollCallbacks, "expected active task poll to be registered");
      const polled = await pollCallbacks.fetcher();
      pollCallbacks.onUpdate(polled);
      await flush();
    },
  };
}

function buttonText(node: Value): string {
  const children = node?.props?.children;
  if (typeof children === "string") return children;
  if (Array.isArray(children)) return children.filter((c) => typeof c === "string").join("");
  return "";
}

test("MAGI-2 inside unified generator locks submit while in-flight, queued, and running, and unlocks retry only after failure", async () => {
  const h = createHarness();
  h.render();

  assert.equal(h.submitButton.props.disabled, false);
  assert.equal(buttonText(h.submitButton), modelGeneratorCopy.en.video.generate);

  // 1. First submit: locks immediately while POST is in flight
  const firstSubmit = h.form.props.onSubmit({ preventDefault() {} });
  await h.flush();
  assert.equal(h.postCalls.length, 1);
  assert.equal(h.postCalls[0].body.model, "magi-2");
  assert.ok(h.postCalls[0].headers["Idempotency-Key"]);
  assert.equal(h.submitButton.props.disabled, true);
  assert.equal(buttonText(h.submitButton), modelGeneratorCopy.en.video.busy);

  // Attempting a second submit while POST is still in flight is blocked
  await h.form.props.onSubmit({ preventDefault() {} });
  await h.flush();
  assert.equal(h.postCalls.length, 1);

  // 2. POST resolves with status "queued": button MUST STAY LOCKED
  h.nextPost.resolve({ task: { id: "task-1", status: "queued" } });
  await firstSubmit;
  await h.flush();
  assert.equal(h.submitButton.props.disabled, true);
  assert.equal(buttonText(h.submitButton), modelGeneratorCopy.en.video.busy);
  assert.ok(h.statusNode, "expected busy status indicator while queued");

  // Re-submitting while queued MUST NOT create a second task
  await h.form.props.onSubmit({ preventDefault() {} });
  await h.flush();
  assert.equal(h.postCalls.length, 1);

  // 3. Poll returns "running": button MUST STAY LOCKED
  await h.deliverPoll({ id: "task-1", status: "running" });
  assert.equal(h.submitButton.props.disabled, true);
  await h.form.props.onSubmit({ preventDefault() {} });
  await h.flush();
  assert.equal(h.postCalls.length, 1);

  // 4. Poll returns "failed": error is shown and retry unlocks
  await h.deliverPoll({ id: "task-1", status: "failed", errorMessage: "Provider timeout" });
  assert.equal(h.submitButton.props.disabled, false);
  assert.equal(buttonText(h.submitButton), modelGeneratorCopy.en.video.generate);
  assert.equal(h.errorNode?.props?.children, "Provider timeout");
  assert.equal(h.statusNode, null);

  // 5. Retry submits a fresh task and renders finished video in the shared preview panel
  const retryDeferred = h.resetNextPost();
  const retrySubmit = h.form.props.onSubmit({ preventDefault() {} });
  await h.flush();
  assert.equal(h.postCalls.length, 2);
  assert.equal(h.submitButton.props.disabled, true);

  retryDeferred.resolve({ task: { id: "task-2", status: "queued" } });
  await retrySubmit;
  await h.flush();
  assert.equal(h.submitButton.props.disabled, true);

  await h.deliverPoll({
    id: "task-2",
    status: "succeeded",
    results: [{ mediaId: "m-2", mediaType: "video", url: "https://cdn.berryon.ai/out.mp4" }],
  });
  assert.equal(h.submitButton.props.disabled, false);
  assert.equal(h.videoNode?.props?.src, "https://cdn.berryon.ai/out.mp4");
});

test("MAGI-2 mode tabs, frame swap, disabled hint, and @image1 mention insertion work cleanly", async () => {
  const h = createHarness();
  h.render();

  // Switch to First frame mode via top mode tab
  const imageTab = h.findByTestId("magi-2-mode-tabs-image");
  assert.ok(imageTab, "expected First frame mode tab");
  imageTab.props.onClick();
  h.render();

  // Submit is disabled with an explicit hint until a first frame is uploaded
  assert.equal(h.submitButton.props.disabled, true);
  assert.ok(h.findByTestId("model-generator-disabled-hint"), "expected disabled hint");
  assert.ok(h.findByTestId("magi-2-frames"), "expected frame pair picker");

  // Upload first and last frame, then swap them
  const fileInputs = h.findAll((n) => n.type === "input" && n.props?.type === "file");
  assert.equal(fileInputs.length, 2);
  fileInputs[0].props.onChange({
    currentTarget: { files: [{ name: "a.png", type: "image/png" }], value: "" },
  });
  await h.flush();
  fileInputs[1].props.onChange({
    currentTarget: { files: [{ name: "b.png", type: "image/png" }], value: "" },
  });
  await h.flush();
  assert.equal(h.submitButton.props.disabled, false);

  const swapButton = h.findByTestId("magi-2-frames-swap");
  assert.ok(swapButton, "expected swap button");
  assert.equal(swapButton.props.disabled, false);
  swapButton.props.onClick();
  h.render();
  assert.equal(h.submitButton.props.disabled, false);

  const submitPromise = h.form.props.onSubmit({ preventDefault() {} });
  await h.flush();
  assert.equal(h.postCalls.length, 1);
  assert.equal(h.postCalls[0].body.videoInputMode, "start-end");
  assert.equal(h.postCalls[0].body.startImage, "https://img.berryon.ai/ref-2.png");
  assert.equal(h.postCalls[0].body.endImage, "https://img.berryon.ai/ref-1.png");
  h.nextPost.resolve({ task: { id: "task-swap", status: "queued" } });
  await submitPromise;
  await h.flush();
  await h.deliverPoll({
    id: "task-swap",
    status: "succeeded",
    results: [{ mediaId: "m-swap", mediaType: "video", url: "https://cdn.berryon.ai/swap.mp4" }],
  });

  // Switch to Reference mode, upload an image, and click @image1 chip to insert into prompt
  const refTab = h.findByTestId("magi-2-mode-tabs-reference");
  assert.ok(refTab, "expected Reference mode tab");
  refTab.props.onClick();
  h.render();
  assert.equal(h.submitButton.props.disabled, true);
  assert.ok(h.findByTestId("model-generator-disabled-hint"));

  const refImageInput = h.findAll(
    (n) => n.type === "input" && n.props?.id === "magi-2-ref-image-input",
  )[0];
  assert.ok(refImageInput, "expected reference image input");
  refImageInput.props.onChange({
    currentTarget: { files: [{ name: "hero.png", type: "image/png" }], value: "" },
  });
  await h.flush();
  assert.equal(h.submitButton.props.disabled, false);

  const mentionChip = h.findByTestId("magi-2-references-mention-@image1");
  assert.ok(mentionChip, "expected clickable @image1 mention chip");
  mentionChip.props.onClick();
  h.render();

  const textarea = h.findAll((n) => n.type === "textarea")[0];
  assert.ok(
    String(textarea.props.value).includes("@image1"),
    `expected prompt to contain @image1, got: ${textarea.props.value}`,
  );
});
