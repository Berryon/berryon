import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const requests: string[] = [];
const subject = {
  id: "sub1",
  name: "Hero",
  description: "hero desc",
  refs: [{ mediaId: "m1", url: "https://media.berryon.art/hero.png", mediaType: "image" }],
};
const asset = {
  id: "a1",
  type: "image",
  title: "Sunset",
  folderId: null,
  r2Url: "https://media.berryon.art/a1.png",
  thumbnailR2Url: null,
  width: 64,
  height: 64,
};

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
  if (url.includes("folders/initialize"))
    return json([{ id: "f1", name: "Campaigns", parentId: null }]);
  if (url.includes("subjects/list")) return json({ items: [subject] });
  if (url.includes("assets/list")) return json({ items: [asset], nextCursor: null });
  return json({});
}) as typeof fetch;

const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowMentionPicker } = await import("./mention-picker");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: unknown[] = [];
const closes: string[] = [];
const reference = {
  edgeId: "e1",
  nodeId: "n1",
  title: "Linked image",
  type: "image",
  number: 1,
  media: { url: "https://media.berryon.art/ref.png" },
};

function renderPicker(overrides: Record<string, unknown> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowMentionPicker, {
          open: true,
          anchorRect: new DOMRect(10, 10, 200, 20),
          references: [reference],
          onSelect: (selection: unknown) => calls.push(selection),
          onClose: (reason: string) => closes.push(reason),
          ...overrides,
        } as never),
      ),
    ),
  );
}

beforeEach(() => {
  calls.length = 0;
  closes.length = 0;
  requests.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("a closed mention picker renders nothing", () => {
  const { container } = renderPicker({ open: false });
  assert.equal(container.querySelector(".nf-mention-picker"), null);
});

test("shows linked references and folder rows", async () => {
  renderPicker();
  await waitFor(() => assert.ok(screen.getByText("Linked image")));
  await waitFor(() => assert.ok(screen.getByText("Campaigns")));
  assert.ok(requests.some((url) => url.includes("folders/initialize")));
});

test("typing filters assets and selecting calls onSelect", async () => {
  renderPicker();
  fireEvent.change(screen.getByRole("combobox", { name: nodeFlowEn.promptEditor.search }), {
    target: { value: "sun" },
  });
  const sunset = await waitFor(() => {
    const rows = document.querySelectorAll<HTMLButtonElement>(".nf-mention-asset-row");
    assert.equal(rows.length, 1);
    assert.match(rows[0]?.textContent ?? "", /Sunset/);
    return rows[0];
  });
  fireEvent.click(sunset);
  await waitFor(() => assert.equal(calls.length, 1));
  const selection = calls[0] as { type: string; assetId: string; title: string };
  assert.equal(selection.type, "asset");
  assert.equal(selection.assetId, "a1");
  assert.equal(selection.title, "Sunset");
});

test("selecting a subject reports the subject selection", async () => {
  renderPicker();
  await waitFor(() => assert.ok(screen.getByText("Hero")));
  fireEvent.click(screen.getByText("Hero"));
  await waitFor(() => assert.equal(calls.length, 1));
  const selection = calls[0] as { type: string; subjectId: string };
  assert.equal(selection.type, "subject");
  assert.equal(selection.subjectId, "sub1");
});

test("a typed query offers creating a subject", async () => {
  const created: string[] = [];
  renderPicker({ onCreateSubject: (name: string) => created.push(name) });
  fireEvent.change(screen.getByRole("combobox", { name: nodeFlowEn.promptEditor.search }), {
    target: { value: "New Hero" },
  });
  const create = await waitFor(() =>
    screen.getByRole("button", {
      name: nodeFlowEn.promptEditor.createSubject.replace("{{name}}", "New Hero"),
    }),
  );
  fireEvent.click(create);
  assert.deepEqual(created, ["New Hero"]);
  assert.deepEqual(closes, ["outside"]);
});

test("escape closes the picker", () => {
  renderPicker();
  fireEvent.keyDown(screen.getByRole("combobox", { name: nodeFlowEn.promptEditor.search }), {
    key: "Escape",
  });
  assert.deepEqual(closes, ["escape"]);
});
