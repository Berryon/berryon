import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { IMAGE_MODEL_REGISTRY } from "@repo/shared";
import { transformSync } from "esbuild";
import { isImageGenerationMarketingTool } from "../../../../api/src/routes/marketing-tools/marketing-tool-policy";
import { modelPages } from "../../../marketing/data/models";
import { publicRouteEntries } from "../../../public-routes";

const localModules = new Map<string, Value>();

type Value = any;
const code = transformSync(
  readFileSync(new URL("./model-generator.tsx", import.meta.url), "utf8"),
  { loader: "tsx", format: "cjs", jsx: "automatic", target: "es2022" },
).code;

function loadLocalModule(name: string, requireImpl: (name: string) => Value) {
  let fileName = "long-image-public-controls.tsx";
  if (name.includes("public-model-generator-shell")) fileName = "public-model-generator-shell.tsx";
  else if (name.includes("public-reference-media-dock"))
    fileName = "public-reference-media-dock.tsx";
  else if (name.includes("public-media-copy")) fileName = "public-media-copy.ts";
  else if (name.includes("insert-prompt-token")) fileName = "insert-prompt-token.ts";
  else if (name.includes("frame")) fileName = "model-generator-frame.tsx";
  const cached = localModules.get(fileName);
  if (cached) return cached;
  const compiled = transformSync(readFileSync(new URL(`./${fileName}`, import.meta.url), "utf8"), {
    format: "cjs",
    jsx: "automatic",
    loader: "tsx",
    target: "es2022",
  }).code;
  const child = { exports: {} as Value };
  localModules.set(fileName, child.exports);
  runInNewContext(compiled, {
    crypto: { randomUUID: () => "ref-id" },
    module: child,
    require: requireImpl,
  });
  localModules.set(fileName, child.exports);
  return child.exports;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

class TestApiError extends Error {
  code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

function harness(signedIn = false, extra: Record<string, Value> = {}) {
  const slots: Value[] = [];
  let cursor = 0;
  let dirty = false;
  let tree: Value;
  const effects: (() => void)[] = [];
  const storage = new Map<string, string>();
  const events: string[] = [];
  const promptHookArgs: Value[] = [];
  const generate = deferred<Value>();
  const refetch = deferred<Value>();
  const generateCalls: Value[] = [];
  const quoteCalls: Value[] = [];
  const state = { signedIn, continueError: false, promptPurchase: async () => false };
  const prompt = {
    aspectRatio: "16:9",
    category: ["product-photography"],
    description: "A prompt",
    prompt: "Make a product image",
    recommendedModel: "gpt-image-2",
    slug: "product",
    suggestedParams: { aspectRatio: "16:9" },
    title: "Product",
    thumbnail: "/product.webp",
  };
  const page = {
    bestFor: ["Product scenes"],
    description: "A model",
    limits: [],
    modelId: "gpt-image-2",
    referenceLinks: [],
    relatedPrompts: [prompt.slug],
    relatedTools: [],
    route: "/models/gpt-image-2",
    seo: { description: "A model", title: "A model" },
    slug: "gpt-image-2",
    title: "GPT Image 2",
  };
  const task = {
    id: "task-1",
    results: [{ mediaId: "media-1", mediaType: "image", url: "https://cdn.test/result.png" }],
    status: "succeeded",
  };
  const hooks = {
    useCallback(callback: Value, deps: Value[]) {
      const index = cursor++;
      if (!slots[index] || deps.some((dep, i) => !Object.is(dep, slots[index].deps[i]))) {
        slots[index] = { callback, deps };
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
      });
    },
    useMemo(factory: Value, deps: Value[]) {
      const index = cursor++;
      if (!slots[index] || deps.some((dep, i) => !Object.is(dep, slots[index].deps[i]))) {
        slots[index] = { deps, value: factory() };
      }
      return slots[index].value;
    },
    useRef(initial: Value) {
      const index = cursor++;
      slots[index] ??= { current: initial };
      return slots[index];
    },
    useState(initial: Value) {
      const index = cursor++;
      slots[index] ??= { value: initial };
      return [
        slots[index].value,
        (value: Value) => {
          const nextValue = typeof value === "function" ? value(slots[index].value) : value;
          if (!Object.is(slots[index].value, nextValue)) {
            slots[index].value = nextValue;
            dirty = true;
          }
        },
      ];
    },
  };
  const module = { exports: {} as Value };
  const jsx = (type: Value, props: Value) => ({ type, props });
  const client = {
    continueMarketingToolTask: async () => {
      if (state.continueError) throw new TestApiError("UNAUTHORIZED");
      return { canvasUrl: "/app" };
    },
    estimateMarketingToolImageCredits: (...args: Value[]) => {
      quoteCalls.push(args);
      return 4;
    },
    generateMarketingToolImage: (args: Value) => {
      generateCalls.push(args);
      return generate.promise;
    },
    getMarketingToolTask: async () => null,
  };

  const requireModule = (name: string): Value => {
    if (
      name.includes("model-generator-frame") ||
      name.includes("long-image-public-controls") ||
      name.includes("public-model-generator-shell") ||
      name.includes("public-reference-media-dock") ||
      name.includes("public-media-copy") ||
      name.includes("insert-prompt-token")
    ) {
      return loadLocalModule(name, requireModule);
    }
    if (name === "@repo/shared") {
      return {
        IMAGE_MODEL_REGISTRY: {
          ...IMAGE_MODEL_REGISTRY,
          "nano-banana-2.1": {
            id: "nano-banana-2.1",
            name: "Nano Banana 2.1",
            supportedAspectRatios: ["1:1", "3:4"],
            supportedSizes: ["1K", "2K", "4K"],
            supportsQuality: false,
          },
          "gpt-image-2": {
            id: "gpt-image-2",
            name: "GPT Image 2",
            supportedAspectRatios: ["1:1", "16:9"],
            supportedSizes: ["1K"],
            supportsQuality: true,
          },
          "midjourney-v7": {
            id: "midjourney-v7",
            name: "Midjourney V7",
            supportedAspectRatios: ["1:1", "16:9"],
            supportedSizes: ["1K"],
            supportsQuality: false,
          },
          "kling-v4-long-image": {
            id: "kling-v4-long-image",
            longImage: true,
            name: "Kling Image 4.0 Long Image",
            supportedAspectRatios: ["1:1"],
            supportedSizes: ["1K", "2K"],
            supportsQuality: false,
          },
        },
        klingWebpageRoles: (count: number, role = "style") => {
          if (count <= 0 || count > 2) return undefined;
          if (count === 1) return [role];
          return ["style", "subject"];
        },
      };
    }
    if (name === "react") return hooks;
    if (name === "react/jsx-runtime") return { Fragment: "Fragment", jsx, jsxs: jsx };
    if (name === "@/lib/api") return { ApiError: TestApiError };
    if (name === "@/lib/auth-client") {
      return {
        useSession: () => ({
          data: state.signedIn ? { user: { id: "user-1" } } : null,
          isPending: false,
          refetch: () => refetch.promise,
        }),
      };
    }
    if (name === "@/lib/first-purchase")
      return { promptFirstPurchase: () => state.promptPurchase() };
    if (name === "@/lib/marketing-tool-client") return client;
    if (name === "@/lib/poll-task") return { pollTask: () => () => {} };
    if (name === "@/components/common/cdn-image") return { CdnImage: "img" };
    if (name === "@/components/ui/marketing-select") {
      // The harness renders one node per imported component, so keep the trigger
      // discoverable as a select and expose the same props the fake tree reads.
      return { MarketingSelect: "select" };
    }
    if (name.endsWith("/locales/account")) {
      return { accountCopy: { en: { buyCredits: "Buy credits" } } };
    }
    if (name.endsWith("/MarketingAuthModal")) return { MarketingAuthModal: "MarketingAuthModal" };
    if (name.endsWith("/MarketingToolPromptVariables")) {
      return { MarketingToolPromptVariables: "MarketingToolPromptVariables" };
    }
    if (name.endsWith("/MarketingToolResultPanel")) {
      return { MarketingToolResultPanel: "MarketingToolResultPanel" };
    }
    if (name.endsWith("/marketing-model-generator-copy")) {
      return {
        modelGeneratorCopy: {
          en: {
            aspectRatio: "Aspect ratio",
            console: "Model generator",
            credits: "Estimated credits",
            examples: "Prompt examples",
            generate: "Generate",
            prompt: "Prompt",
            signIn: "Sign in to generate",
            styles: "Style",
            stylePreview: "Style preview",
            subject: "Subject",
            subjectHint: "Keep your own idea. The selected style is applied when you generate.",
            longImage: {
              add: "Add images",
              ecommerce: "Product details",
              ecommerceHint: "refs",
              length: "Length",
              long: "Long",
              medium: "Medium",
              mode: "Mode",
              readFailed: "read",
              refDimensions: "dim",
              refRatio: "ratio",
              refSize: "size",
              refType: "type",
              references: "References",
              remove: "Remove",
              role: "One reference is",
              short: "Short",
              style: "Style",
              subject: "Subject",
              wait: "wait",
              webpage: "Webpage",
              webpageHint: "web",
            },
          },
        },
      };
    }
    if (name.endsWith("/useMarketingToolAnalytics")) {
      return {
        useMarketingToolAnalytics: () => ({
          trackMarketingToolEvent: (eventName: string) => events.push(eventName),
          trackResultReady: (nextTask: Value) => {
            if (nextTask.status === "succeeded") events.push("marketing_tool_generate_result");
          },
        }),
      };
    }
    if (name.endsWith("/useMarketingToolPrompts")) {
      return {
        useMarketingToolPrompts: (args: Value) => {
          promptHookArgs.push(args);
          const { prompts } = args;
          return {
            availablePrompts: prompts,
            draftKey: "draft",
            hydrated: true,
            prompt: (extra.selectedPrompt ?? prompts[0])?.prompt ?? "",
            selectPrompt: () => prompts[0],
            selectedPrompt: extra.selectedPrompt ?? prompts[0],
            selectedPromptKey: "selected",
            selectedPromptSlug: (extra.selectedPrompt ?? prompts[0])?.slug ?? "",
            setPrompt: () => {},
          };
        },
      };
    }
    if (name.endsWith("/i18n")) return { getLocalizedPath: (route: string) => route };
    if (name.endsWith("/components")) {
      return {
        componentCopy: {
          en: {
            marketingToolRunner: {
              auth: {},
              errors: {
                generationFailed: "Generation failed",
                openCanvasFailed: "Could not open canvas",
                refreshFailed: "Could not refresh",
                startFailed: "Could not start",
              },
              fillVariablesToGenerate: "Fill variables",
              promptVariables: {},
            },
          },
        },
      };
    }
    if (name.endsWith("/marketing-tools-api")) {
      return {
        consumePendingMarketingGeneration: (key: string, options: Value) => {
          if (!options.ready) return false;
          const token = storage.get(key);
          storage.delete(key);
          return options.canSubmit && token === options.expectedToken;
        },
        getPrimaryImageResult: (nextTask: Value) => nextTask?.results?.[0] ?? null,
        getTaskAspectRatio: () => "1:1",
        readStorage: (key: string) => storage.get(key) ?? null,
        removeStorage: (key: string) => storage.delete(key),
        storageKey: (slug: string, suffix: string) => `${slug}:${suffix}`,
        toCssAspectRatio: (ratio: string) => ratio,
        writeStorage: (key: string, value: string) => storage.set(key, value),
      };
    }
    if (name.endsWith("/prompt-quality")) return { extractPromptVariables: () => [] };
    return {};
  };

  runInNewContext(code, {
    crypto: { randomUUID: () => "pending-token" },
    module,
    require: requireModule,
  });

  const render = () => {
    let iterations = 0;
    do {
      assert.ok(iterations++ < 30, "render loop");
      dirty = false;
      cursor = 0;
      tree = module.exports.ModelGenerator({
        locale: "en",
        page,
        prompts: [prompt],
        supportedAspectRatios: ["1:1"],
        ...extra,
      });
      for (const effect of effects.splice(0)) effect();
    } while (dirty);
  };
  function expand(node: Value): Value {
    if (node && typeof node === "object" && typeof node.type === "function") {
      return expand(node.type(node.props));
    }
    return node;
  }
  function find(type: string, node = tree): Value {
    node = expand(node);
    if (!node || typeof node !== "object") return null;
    if (node.type === type) return node.props;
    for (const child of [node.props?.children].flat(Number.POSITIVE_INFINITY)) {
      const result = find(type, child ?? null);
      if (result) return result;
    }
    return null;
  }
  function findByTestId(testId: string, node = tree): Value {
    node = expand(node);
    if (!node || typeof node !== "object") return null;
    if (node.props?.["data-testid"] === testId) return node.props;
    for (const child of [node.props?.children].flat(Number.POSITIVE_INFINITY)) {
      const result = findByTestId(testId, child ?? null);
      if (result) return result;
    }
    return null;
  }
  function findAll(type: string, node = tree): Value[] {
    node = expand(node);
    if (!node || typeof node !== "object") return [];
    const matches = node.type === type ? [node.props] : [];
    return matches.concat(
      [node.props?.children]
        .flat(Number.POSITIVE_INFINITY)
        .flatMap((child) => findAll(type, child ?? null)),
    );
  }
  render();
  return {
    events,
    find,
    findAll,
    findByTestId,
    generate,
    generateCalls,
    promptHookArgs,
    quoteCalls,
    refetch,
    render,
    state,
    storage,
    task,
    async settle() {
      for (let i = 0; i < 12; i++) {
        await Promise.resolve();
        render();
      }
    },
  };
}

test("the shared model runner stops before its injected generator, then waits for an explicit retry", async () => {
  const h = harness(true);
  const profile = deferred<boolean>();
  let checks = 0;
  h.state.promptPurchase = () => {
    checks++;
    return profile.promise;
  };
  h.findByTestId("model-generator-submit").onClick();
  h.findByTestId("model-generator-submit").onClick();
  await h.settle();
  assert.equal(checks, 1);
  assert.equal(h.generateCalls.length, 0);
  profile.resolve(true);
  await h.settle();
  assert.equal(h.generateCalls.length, 0);
  assert.equal(h.find("MarketingToolResultPanel").status, "idle");
  h.state.promptPurchase = async () => false;
  await h.settle();
  assert.equal(h.generateCalls.length, 0, "dismissing the dialog cannot auto-submit");
  h.findByTestId("model-generator-submit").onClick();
  await h.settle();
  assert.equal(h.generateCalls.length, 1);
  assert.equal(h.generateCalls[0].prompt, "Make a product image");
});

test("authentication uses a matching token and successful modal close does not cancel generation", async () => {
  const h = harness();
  h.findByTestId("model-generator-submit").onClick();
  h.render();
  const modal = h.find("MarketingAuthModal");
  assert.equal(h.storage.get("gpt-image-2:pending-generate"), "pending-token");

  const authenticated = modal.onAuthenticated();
  h.state.signedIn = true;
  h.render();
  assert.equal(h.events.includes("marketing_tool_generate_submit"), false);

  h.refetch.resolve({});
  await authenticated;
  h.find("MarketingAuthModal").onOpenChange(false);
  await h.settle();
  assert.equal(h.events.includes("marketing_tool_generate_submit"), true);
  assert.equal(h.storage.has("gpt-image-2:pending-generate"), false);

  h.generate.resolve({ task: h.task });
  await h.settle();
  assert.equal(h.events.includes("marketing_tool_generate_accepted"), true);
  assert.equal(h.events.includes("marketing_tool_generate_result"), true);
});

test("closing during authentication cancels generation intent and continuation auth stays separate", async () => {
  const h = harness();
  h.findByTestId("model-generator-submit").onClick();
  h.render();
  const modal = h.find("MarketingAuthModal");
  const authenticated = modal.onAuthenticated();
  modal.onOpenChange(false);
  h.render();
  assert.equal(h.storage.has("gpt-image-2:pending-generate"), false);
  h.state.signedIn = true;
  h.refetch.resolve({});
  await authenticated;
  await h.settle();
  assert.equal(h.events.includes("marketing_tool_generate_submit"), false);

  const signedIn = harness(true);
  signedIn.state.continueError = true;
  signedIn.generate.resolve({ task: signedIn.task });
  signedIn.findByTestId("model-generator-submit").onClick();
  await signedIn.settle();
  signedIn.state.signedIn = false;
  signedIn.render();
  await signedIn.find("MarketingToolResultPanel").onContinue();
  await signedIn.settle();
  assert.equal(signedIn.find("MarketingAuthModal").open, true);
  assert.equal(signedIn.storage.has("gpt-image-2:pending-generate"), false);
  assert.equal(
    signedIn.events.filter((event) => event === "marketing_tool_generate_submit").length,
    1,
  );
});

test("preparePrompt is applied at generate time and can hide the example-prompt wall", async () => {
  const h = harness(true, {
    controls: { type: "MarketingStylePicker", props: {} },
    hidePromptExamples: true,
    modelId: "gpt-image-2",
    preparePrompt: (nextPrompt: string) => ({
      prompt: `${nextPrompt}\n\nStyle direction:\nRender as a stop-motion clay set.`,
      promptSlug: "gpt-image-2-style-clay",
    }),
  });
  assert.ok(h.find("MarketingStylePicker"));
  assert.equal(h.find("MarketingToolResultPanel").presentation, "workspace");
  h.findByTestId("model-generator-submit").onClick();
  await h.settle();
  assert.equal(h.generateCalls.length, 1);
  assert.match(h.generateCalls[0].prompt, /^Make a product image/);
  assert.match(h.generateCalls[0].prompt, /Style direction:/);
  assert.match(h.generateCalls[0].prompt, /stop-motion clay/);
  assert.equal(h.generateCalls[0].promptSlug, "gpt-image-2-style-clay");
  assert.equal(h.generateCalls[0].model, "gpt-image-2");
  h.generate.resolve({ task: h.task });
  await h.settle();
  assert.equal(h.events.includes("marketing_tool_generate_accepted"), true);
});

test("uses the selected prompt thumbnail unless prompt examples are hidden", () => {
  const visible = harness(false, {
    preview: { alt: "Fallback", src: "/fallback.webp" },
  });
  assert.equal(visible.find("MarketingToolResultPanel").emptyPreview.alt, "Product");
  assert.equal(visible.find("MarketingToolResultPanel").emptyPreview.src, "/product.webp");

  const hidden = harness(false, {
    hidePromptExamples: true,
    preview: { alt: "Fallback", src: "/fallback.webp" },
  });
  assert.equal(hidden.find("MarketingToolResultPanel").emptyPreview.alt, "Fallback");
  assert.equal(hidden.find("MarketingToolResultPanel").emptyPreview.src, "/fallback.webp");
});

test("keeps the generator usable without prompt examples", () => {
  const h = harness(false, {
    prompts: [],
    preview: { alt: "Fallback", src: "/fallback.webp" },
  });
  assert.ok(h.findByTestId("model-generator-submit"));
  assert.equal(h.promptHookArgs[0].startBlank, true);
  assert.equal(h.find("MarketingToolPromptVariables"), null);
  assert.equal(h.find("MarketingToolResultPanel").emptyPreview, undefined);
  assert.equal(h.find("textarea").value, "");
});

test("does not undo a manual model override for the selected prompt", () => {
  const h = harness(true, { modelIds: ["gpt-image-2", "midjourney-v7"] });
  const modelSelect = h.find("select");
  modelSelect.onValueChange("midjourney-v7");
  h.render();
  assert.equal(h.find("select").value, "midjourney-v7");
  assert.equal(h.findAll("select")[1].value, "16:9");
});

test("does not use a hash-loaded prompt as model-page evidence", () => {
  const h = harness(false, {
    prompts: [],
    selectedPrompt: {
      aspectRatio: "16:9",
      category: ["product-photography"],
      description: "External archive prompt",
      prompt: "Use the external archive prompt",
      recommendedModel: "gpt-image-2",
      slug: "external-archive-prompt",
      thumbnail: "/external.webp",
      suggestedParams: { aspectRatio: "16:9" },
      title: "External archive prompt",
    },
  });
  assert.equal(h.find("MarketingToolResultPanel").emptyPreview, undefined);
});

test("Nano Banana 2.1 uses its own sizes, prompt budget and a text-only quote", async () => {
  const h = harness(true, { modelIds: ["nano-banana-2.1"] });
  const selects = h.findAll("select");
  assert.equal(selects.length, 2);
  assert.deepEqual(
    selects[1].options.map((option: Value) => option.label),
    ["1K", "2K", "4K"],
  );
  assert.equal(h.find("textarea").maxLength, 4000);
  assert.equal(h.find("textarea").minLength, 3);
  selects[1].onValueChange("4K");
  h.render();
  assert.deepEqual(Array.from(h.quoteCalls.at(-1)), ["nano-banana-2.1", "1:1", "4K", "medium", 0]);
  h.findByTestId("model-generator-submit").onClick();
  await h.settle();
  assert.equal(h.generateCalls[0].model, "nano-banana-2.1");
  assert.equal(h.generateCalls[0].imageSize, "4K");
  assert.equal(h.generateCalls[0].toolSlug, "model-generator");
  assert.equal(h.generateCalls[0].referenceImageUrl, undefined);

  for (const prompt of ["ab", "x".repeat(4001)]) {
    const blocked = harness(true, {
      modelIds: ["nano-banana-2.1"],
      selectedPrompt: { prompt, slug: "budget", suggestedParams: {} },
    });
    assert.equal(blocked.findByTestId("model-generator-submit").disabled, true);
  }
  assert.equal(harness().find("textarea").maxLength, undefined);
});

test("image-size presets select only supported sizes and preserve a manual change", () => {
  const h = harness(true, {
    modelIds: ["nano-banana-2.1"],
    selectedPrompt: {
      prompt: "Make a poster",
      slug: "poster",
      suggestedParams: { imageSize: "2K" },
    },
  });
  assert.equal(h.findAll("select")[1].value, "2K");
  h.findAll("select")[1].onValueChange("4K");
  h.render();
  assert.equal(h.findAll("select")[1].value, "4K");
  const fallback = harness(true, {
    modelIds: ["nano-banana-2.1"],
    selectedPrompt: {
      prompt: "Make a poster",
      slug: "poster",
      suggestedParams: { imageSize: "0.5K" },
    },
  });
  assert.equal(fallback.findAll("select")[1].value, "1K");
});

test("Kling long image sends webpage settings without length, aspect, or quality", async () => {
  const h = harness(true, {
    modelId: "kling-v4-long-image",
    page: {
      modelId: "kling-v4-long-image",
      route: "/kling-image-4-0-long-image",
      slug: "kling-image-4-0-long-image",
      title: "Kling Image 4.0 Long Image",
    },
    prompts: [
      {
        prompt: "Design a long webpage image for a ceramic studio.",
        slug: "webpage",
        suggestedParams: { longImageSkill: "webpage" },
        title: "Webpage",
      },
    ],
  });
  const webpageTab = h.findByTestId("long-image-mode-tabs-webpage");
  assert.ok(webpageTab);
  assert.equal(webpageTab["aria-selected"], true);
  assert.equal(
    h
      .findAll("select")
      .some((select) => select.options?.some((option: Value) => option.value === "16:9")),
    false,
  );
  h.findByTestId("model-generator-submit").onClick();
  await h.settle();
  assert.equal(h.generateCalls[0].model, "kling-v4-long-image");
  assert.equal(h.generateCalls[0].aspectRatio, "1:1");
  assert.equal(h.generateCalls[0].quality, undefined);
  assert.equal(h.generateCalls[0].longImage.skill, "webpage");
  assert.equal(h.generateCalls[0].longImage.length, undefined);
  assert.equal("webpageRoles" in h.generateCalls[0].longImage, false);
  assert.equal(h.generateCalls[0].referenceImageUrls, undefined);
  assert.equal(h.generateCalls[0].toolSlug, "kling-image-4-0-long-image");
});

for (const page of modelPages.filter(
  (page) =>
    page.modelId in IMAGE_MODEL_REGISTRY &&
    publicRouteEntries.some((route) => route.path === page.slug),
)) {
  test(`${page.slug} submit sends an API-supported slug and its selected model`, async () => {
    const h = harness(true, { page });
    h.findByTestId("model-generator-submit").onClick();
    await h.settle();
    assert.equal(h.generateCalls.length, 1);
    const request = h.generateCalls[0];
    assert.equal(request.toolSlug, page.slug);
    assert.equal(request.model, page.modelId);
    assert.equal(isImageGenerationMarketingTool(request.toolSlug), true);
    assert.ok(request.prompt);
  });
}
