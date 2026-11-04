import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { NodeFlowLibraryAsset } from "./library-types";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowLibraryItem } = await import("./library-item");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const asset: NodeFlowLibraryAsset = {
  id: "asset-1",
  title: "Sunset still",
  type: "image",
  r2Url: "https://media.berryon.art/sunset.png",
  folderId: null,
  createdAt: "2026-10-01T00:00:00.000Z",
  isFavorite: false,
};

const calls: string[] = [];

function fakeActions(overrides: Record<string, unknown> = {}) {
  return {
    state: null,
    receipt: null,
    busy: false,
    begin: (action: string, target: { id: string }) => {
      calls.push(`begin:${action}:${target.id}`);
      return true;
    },
    submit: async (input?: unknown) => {
      calls.push(`submit:${JSON.stringify(input)}`);
    },
    cancel: () => calls.push("cancel"),
    ...overrides,
  };
}

function renderItem(overrides: Record<string, unknown> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowLibraryItem, {
          asset,
          path: "Brand / Stills",
          disabled: false,
          inserting: false,
          onInsert: (target: NodeFlowLibraryAsset) => calls.push(`insert:${target.id}`),
          actions: fakeActions(),
          ...overrides,
        } as never),
      ),
    ),
  );
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("renders the asset name, path and insert action", () => {
  renderItem();
  const insert = screen.getByRole("button", {
    name: nodeFlowEn.library.insertAsset.replace("{{title}}", "Sunset still"),
  });
  assert.ok(insert);
  assert.match(insert.textContent ?? "", /Sunset still/);
  assert.match(insert.textContent ?? "", /Brand \/ Stills/);
});

test("clicking the row inserts the asset", () => {
  renderItem();
  fireEvent.click(screen.getByRole("button", { name: /Sunset still/ }));
  assert.deepEqual(calls, ["insert:asset-1"]);
});

test("disabled and inserting rows do not insert", () => {
  renderItem({ disabled: true });
  const disabled = screen.getByRole("button", { name: /Sunset still/ }) as HTMLButtonElement;
  assert.equal(disabled.disabled, true);
  fireEvent.click(disabled);
  assert.deepEqual(calls, []);
  cleanup();
  renderItem({ inserting: true });
  const inserting = screen.getByRole("button", { name: /Sunset still/ }) as HTMLButtonElement;
  assert.equal(inserting.disabled, true);
  assert.equal(inserting.getAttribute("aria-busy"), "true");
  assert.match(screen.getByText(nodeFlowEn.library.inserting).textContent ?? "", /Inserting/);
  fireEvent.click(inserting);
  assert.deepEqual(calls, []);
});

test("focusing the row opens the preview and applies the asset", () => {
  renderItem();
  const insert = screen.getByRole("button", { name: /Sunset still/ });
  fireEvent.focus(insert);
  const preview = screen.getByLabelText(
    nodeFlowEn.library.preview.replace("{{title}}", "Sunset still"),
  );
  assert.ok(preview);
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.applyToCanvas }));
  assert.deepEqual(calls, ["insert:asset-1"]);
});

test("rename mode shows the inline input and submits the new title", () => {
  renderItem({
    actions: fakeActions({
      state: { id: "s1", action: "rename", asset, pending: false, message: null, uncertain: false },
    }),
  });
  const input = screen.getByRole("textbox", {
    name: nodeFlowEn.library.actions.renameLabel,
  }) as HTMLInputElement;
  assert.equal(input.value, "Sunset still");
  fireEvent.change(input, { target: { value: "Renamed still" } });
  fireEvent.submit(input.closest("form") as HTMLFormElement);
  assert.deepEqual(calls, ['submit:{"title":"Renamed still"}']);
});

test("escape in rename mode cancels", () => {
  renderItem({
    actions: fakeActions({
      state: { id: "s1", action: "rename", asset, pending: false, message: null, uncertain: false },
    }),
  });
  fireEvent.keyDown(screen.getByRole("textbox", { name: nodeFlowEn.library.actions.renameLabel }), {
    key: "Escape",
  });
  assert.deepEqual(calls, ["cancel"]);
});

test("the actions menu begins rename and download", () => {
  renderItem();
  fireEvent.pointerDown(screen.getByRole("button", { name: nodeFlowEn.library.actions.more }));
  fireEvent.click(screen.getByRole("menuitem", { name: nodeFlowEn.library.actions.rename }));
  assert.deepEqual(calls, ["begin:rename:asset-1"]);
  calls.length = 0;
  fireEvent.pointerDown(screen.getByRole("button", { name: nodeFlowEn.library.actions.more }));
  fireEvent.click(screen.getByRole("menuitem", { name: nodeFlowEn.library.actions.download }));
  assert.deepEqual(calls, ["begin:download:asset-1"]);
});
