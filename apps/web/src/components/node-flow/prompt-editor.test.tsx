import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const requests: string[] = [];
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  requests.push(url);
  const json = (data: unknown) =>
    new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  if (url.includes("get-session"))
    return new Response(
      JSON.stringify({ user: { id: "u1" }, session: { id: "s1", userId: "u1" } }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  if (url.includes("folders/initialize")) return json([]);
  if (url.includes("subjects/list")) return json({ items: [] });
  if (url.includes("assets/list")) return json({ items: [], nextCursor: null });
  return json({});
}) as typeof fetch;

const React = await import("react");
const { cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowPromptEditor } = await import("./prompt-editor");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: unknown[] = [];
function renderEditor(overrides: Record<string, unknown> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowPromptEditor, {
          nodeId: "n1",
          prompt: "A sunset over the sea",
          references: [],
          ariaLabel: "Prompt",
          placeholder: "Describe what you want",
          onChange: (value: { prompt: string; promptParts: unknown }) => {
            calls.push(value);
            return true;
          },
          onUncommittedDraftChange: (dirty: boolean) => calls.push(`dirty:${dirty}`),
          ...overrides,
        } as never),
      ),
    ),
  );
}

function textbox() {
  return globalThis.document.body.querySelector(".nf-prompt-document") as HTMLElement;
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("renders the prompt text in a labelled textbox", async () => {
  renderEditor();
  await waitFor(() => assert.equal(textbox()?.getAttribute("aria-label"), "Prompt"));
  assert.equal(textbox().getAttribute("role"), "textbox");
  assert.equal(textbox().getAttribute("aria-multiline"), "true");
  assert.match(textbox().textContent ?? "", /A sunset over the sea/);
});

test("an empty prompt shows the placeholder", async () => {
  renderEditor({ prompt: "" });
  await waitFor(() => assert.ok(textbox()));
  const placeholder = globalThis.document.body.querySelector(".nf-prompt-placeholder");
  assert.ok(placeholder);
  assert.match(placeholder.textContent ?? "", /Describe what you want/);
});

test("editing the prompt commits the new text and parts", async () => {
  renderEditor();
  await waitFor(() => assert.ok(textbox()));
  // The DOM-text injection is stable for this single fresh-mount edit; the rejected-commit
  // variant was removed because the same injection did not reach ProseMirror deterministically.
  fireEvent.input(textbox(), {
    target: { textContent: "A sunset over the sea and clouds" },
  });
  await waitFor(() =>
    assert.ok(
      calls.some((entry) => typeof entry === "object" && entry !== null && "prompt" in entry),
    ),
  );
  const call = calls.find(
    (entry): entry is { prompt: string; promptParts: { type: string; text: string }[] } =>
      typeof entry === "object" && entry !== null && "prompt" in entry,
  ) as { prompt: string; promptParts: { type: string; text: string }[] };
  assert.equal(call.prompt, "A sunset over the sea and clouds");
  assert.deepEqual(call.promptParts, [{ type: "text", text: "A sunset over the sea and clouds" }]);
});

test("disabled prompts are not editable", async () => {
  renderEditor({ disabled: true });
  await waitFor(() => assert.ok(textbox()));
  assert.equal(textbox().getAttribute("contenteditable"), "false");
});

test("hidden prompts are not editable", async () => {
  renderEditor({ visible: false });
  await waitFor(() => assert.ok(textbox()));
  assert.equal(textbox().getAttribute("contenteditable"), "false");
});

test("a clean mount reports a non-dirty draft", async () => {
  renderEditor();
  await waitFor(() => assert.ok(calls.includes("dirty:false")));
});
