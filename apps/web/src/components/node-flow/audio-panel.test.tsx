import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, formatCostUsd, quoteTtsMicroUsd } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";

const dom = installDomTestGlobals();
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { audio: audioEn } = await import("@/locales/en/node-flow-audio");
const { audio: audioZh } = await import("@/locales/zh-CN/node-flow-audio");
const { useRechargeStore } = await import("@/stores/use-recharge-store");
const { env } = await import("@/env");
const { NodeFlowAudioPanel } = await import("./audio-panel");

async function createI18n(lng: "en" | "zh-CN") {
  const instance = i18next.createInstance();
  await instance.init({
    lng,
    fallbackLng: lng,
    defaultNS: "nodeFlow",
    resources: {
      en: { nodeFlow: { audio: audioEn } },
      "zh-CN": { nodeFlow: { audio: audioZh } },
    },
  });
  return instance;
}

afterEach(() => {
  useRechargeStore.getState().close();
  cleanup();
});
after(() => dom.restore());

function flowDocument() {
  const document = createNodeFlowDocument();
  document.nodes.push(
    createNodeFlowNode("video", { x: 0, y: 0 }, { id: "shot-1", title: "Shot", prompt: "Move" }),
  );
  return document;
}

async function mount(
  generateVoiceover?: (...args: never[]) => Promise<never>,
  lng: "en" | "zh-CN" = "en",
) {
  const instance = await createI18n(lng);
  const editor = { commit: () => true } as never;
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(
      <I18nextProvider i18n={instance}>
        <NodeFlowAudioPanel
          ownerId="owner-a"
          document={flowDocument()}
          editor={editor}
          locked={false}
          open
          generateVoiceover={generateVoiceover as never}
          loadAudioAssets={generateVoiceover ? async () => [] : undefined}
        />
      </I18nextProvider>,
    );
  });
  const text = view.container.querySelector<HTMLTextAreaElement>("[data-audio-text]")!;
  return { view, text };
}

const text = (container: HTMLElement, selector: string) =>
  container.querySelector(selector)?.textContent ?? null;

test("the timeline voiceover hint is honest pay-as-you-go copy and quotes the live cost", async () => {
  const { view, text: input } = await mount(async () => {
    throw new Error("unused");
  });
  assert.doesNotMatch(view.container.textContent ?? "", /not charged|platform covers/i);
  assert.match(view.container.textContent ?? "", /per character from your balance/);
  assert.equal(text(view.container, "[data-audio-cost-estimate]"), null);

  fireEvent.change(input, { target: { value: "x".repeat(120) } });
  const quote = quoteTtsMicroUsd({ modelId: "kokoro", textLength: 120 }).microUsd;
  assert.equal(
    text(view.container, "[data-audio-cost-estimate]"),
    `Estimated cost: ${formatCostUsd(quote)}`,
  );
});

test("self-hosted voiceover keeps the provider notice without quoting a price", async (t) => {
  const original = env.VITE_SELF_HOST_MODE;
  t.after(() => {
    env.VITE_SELF_HOST_MODE = original;
  });
  env.VITE_SELF_HOST_MODE = true;
  const { view, text: input } = await mount(async () => {
    throw new Error("unused");
  }, "zh-CN");
  assert.match(view.container.textContent ?? "", /以服务商账单为准/);
  assert.doesNotMatch(view.container.textContent ?? "", /余额/);
  fireEvent.change(input, { target: { value: `  ${"文".repeat(500)}  ` } });
  assert.equal(text(view.container, "[data-audio-cost-estimate]"), null);
});

test("the timeline binds the library and paid request to the editor owner", async (t) => {
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  const calls: [string, string | null][] = [];
  let approvedMicroUsd: number | undefined;
  globalThis.fetch = async (input, init) => {
    const path = new URL(input instanceof Request ? input.url : String(input)).pathname;
    const owner = new Headers(init?.headers).get("X-Expected-User-Id");
    calls.push([path, owner]);
    if (path === "/api/tts/generate") {
      approvedMicroUsd = JSON.parse(String(init?.body)).approvedMicroUsd;
      return Response.json({ success: false, error: { code: "UNAUTHORIZED" } }, { status: 401 });
    }
    return Response.json({ success: true, data: { items: [] } });
  };
  const { view, text: input } = await mount();
  fireEvent.change(input, { target: { value: "  Test voice  " } });
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-audio-generate]")!);
  });
  assert.deepEqual(calls, [
    ["/api/assets/list", "owner-a"],
    ["/api/tts/generate", "owner-a"],
  ]);
  assert.equal(approvedMicroUsd, quoteTtsMicroUsd({ modelId: "kokoro", textLength: 10 }).microUsd);
  assert.ok(text(view.container, "[data-audio-error]"));
});

test("the zh-CN timeline hint never claims the platform pays and avoids retired currency words", async () => {
  const { view } = await mount(async () => {
    throw new Error("unused");
  }, "zh-CN");
  const content = view.container.textContent ?? "";
  assert.match(content, /\u4f59\u989d/);
  assert.doesNotMatch(
    content,
    /\u4e0d\u5411\u4f60\u6263\u8d39|\u7531\u5e73\u53f0\u627f\u62c5|\u79ef\u5206|\u70b9\u6570/,
  );
});

test("a 429 shows the retry-after wait, a 402 opens top-up, other errors stay generic", async () => {
  const failures = [
    { status: 429, code: "RATE_LIMITED", details: { retryAfterSeconds: 9 } },
    { status: 402, code: "INSUFFICIENT_BALANCE" },
    { status: 500, code: "INTERNAL_ERROR" },
  ];
  const expected = [
    "Too many voiceover requests. Try again in 9s.",
    "Not enough balance for this voiceover. Top up and try again.",
    "Could not generate the voiceover. Try again.",
  ];
  let call = 0;
  const { view, text: input } = await mount(async () => {
    throw Object.assign(new Error("server text"), failures[call++]);
  });
  fireEvent.change(input, { target: { value: "Hello" } });
  const generate = view.container.querySelector<HTMLButtonElement>("[data-audio-generate]")!;
  for (const message of expected) {
    await act(async () => {
      fireEvent.click(generate);
    });
    assert.equal(text(view.container, "[data-audio-error]"), message);
    // Only the balance failure opens the purchase flow (flushed after the click settles).
    await act(async () => {});
    assert.equal(useRechargeStore.getState().isOpen, message.startsWith("Not enough"));
    useRechargeStore.getState().close();
  }
});

test("resets the cached requestKey after a terminal attempts-exhausted 429 so retry recovers", async () => {
  const keys: (string | undefined)[] = [];
  let attempt = 0;
  const { view, text: input } = await mount(async (_input, requestKey?: string) => {
    keys.push(requestKey);
    attempt += 1;
    if (attempt === 1) {
      throw Object.assign(new Error("exhausted"), {
        status: 429,
        code: "TTS_ATTEMPTS_EXHAUSTED",
      });
    }
    return {
      assetId: "a1",
      url: "https://media.berryon.ai/ok.wav",
      title: "ok",
      mimeType: "audio/wav",
      durationSeconds: 1,
    } as never;
  });
  fireEvent.change(input, { target: { value: "Retry me" } });
  const generate = view.container.querySelector<HTMLButtonElement>("[data-audio-generate]")!;
  await act(async () => {
    fireEvent.click(generate);
  });
  assert.equal(
    text(view.container, "[data-audio-error]"),
    "Could not generate the voiceover. Try again.",
  );
  await act(async () => {
    fireEvent.click(generate);
  });
  assert.equal(keys.length, 2);
  assert.notEqual(keys[0], keys[1]);
});
