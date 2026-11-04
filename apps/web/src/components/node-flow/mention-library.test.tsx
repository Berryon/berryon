import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { MentionRow } from "./mention-library-model";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { MentionLibraryRow } = await import("./mention-library");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const links: unknown[] = [];
const baseProps = {
  id: "row-1",
  selected: false,
  disabled: false,
  query: "",
  shortcut: 1,
  onActive: () => {},
  onSelect: () => links.push("select"),
};

type MentionLibraryRowProps = React.ComponentProps<typeof MentionLibraryRow>;

function renderRow(row: MentionRow, overrides: Partial<MentionLibraryRowProps> = {}) {
  render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(MentionLibraryRow, { ...baseProps, ...overrides, row }),
    ),
  );
}

beforeEach(() => {
  links.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("linked mention row shows thumbnail, title, number and selects on click", () => {
  renderRow({
    kind: "linked",
    reference: {
      edgeId: "e",
      nodeId: "node-a",
      type: "image",
      title: "Ref A",
      media: { id: "m", url: "https://img.berryon.art/a.png" },
      number: 2,
    },
  } satisfies MentionRow);
  const option = screen.getByRole("option");
  assert.equal(option.getAttribute("aria-selected"), "false");
  assert.equal(option.textContent?.includes("Ref A"), true);
  assert.equal(option.textContent?.includes("#2"), true);
  assert.match(option.querySelector("img")?.getAttribute("src") ?? "", /a\.png/);
  assert.equal(option.querySelector("kbd")?.textContent, "1");
  fireEvent.click(option);
  assert.deepEqual(links, ["select"]);
});

test("asset mention row highlights the query and shows the folder path", () => {
  renderRow(
    {
      kind: "asset",
      asset: {
        folderId: "folder-1",
        part: {
          type: "asset",
          assetId: "asset-1",
          title: "产品主图",
          media: { url: "https://img.berryon.art/asset.png" },
        },
      },
      path: "/Products",
    } satisfies MentionRow,
    { query: "产品", selected: true },
  );
  const option = screen.getByRole("option");
  assert.equal(option.getAttribute("aria-selected"), "true");
  assert.equal(option.querySelector(".nf-mention-match")?.textContent, "产品");
  assert.equal(option.textContent?.includes("/Products"), true);
});

test("subject row shows cover, description, extra parts and user badge", () => {
  renderRow({
    kind: "subject",
    subject: {
      id: "s",
      name: "Hero",
      description: "Primary character",
      refs: [],
    },
    parts: [
      { assetId: "a", title: "Hero cover", media: { url: "https://img.berryon.art/cover.png" } },
      { assetId: "b", title: "Hero alt", media: { url: "https://img.berryon.art/alt.png" } },
    ],
  } satisfies MentionRow);
  const option = screen.getByRole("option");
  assert.equal(option.querySelectorAll("img").length, 2);
  assert.equal(option.textContent?.includes("Primary character"), true);
  assert.ok(option.querySelector(".nf-mention-subject-badge"));
});

test("folder, back and more rows keep their labels and disabled state", () => {
  renderRow({
    kind: "folder",
    folder: { id: "folder-1", name: "Products" },
  } satisfies MentionRow);
  let option = screen.getByRole("option");
  assert.equal(option.textContent?.includes("Products"), true);
  cleanup();

  renderRow({
    kind: "back",
    folder: { id: "folder-1", name: "Products" },
  } satisfies MentionRow);
  const back = screen.getByRole("option");
  assert.match(back.getAttribute("aria-label") ?? "", /Products/);
  cleanup();

  renderRow({ kind: "more", section: "library", count: 7 } satisfies MentionRow, {
    disabled: true,
  });
  option = screen.getByRole("option");
  assert.equal(option.hasAttribute("disabled"), true);
  assert.equal(option.textContent?.includes("7"), true);
});
