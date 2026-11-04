import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { ReactFlow } = await import("@xyflow/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowUIProvider } = await import("./context");
const { NodeFlowStackCards } = await import("./stack-cards");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: unknown[] = [];
function makeDocument(collapsed: boolean) {
  const document = createNodeFlowDocument();
  document.nodes.push(
    {
      id: "a",
      type: "image",
      position: { x: 0, y: 0 },
      title: "Alpha",
      media: { id: "ma", url: "https://media.berryon.art/a.png" },
    } as never,
    {
      id: "b",
      type: "image",
      position: { x: 20, y: 20 },
      title: "Beta",
      media: { id: "mb", url: "https://media.berryon.art/b.png" },
    } as never,
    {
      id: "c",
      type: "image",
      position: { x: 400, y: 0 },
      title: "Outside",
      media: { id: "mc", url: "https://media.berryon.art/c.png" },
    } as never,
  );
  document.stacks = [{ id: "s1", nodeIds: ["a", "b"], collapsed }] as never;
  document.edges = [
    { id: "e-int", source: "a", target: "b" },
    { id: "e-ext", source: "c", target: "a" },
  ] as never;
  return document;
}

const rfNodes = [
  { id: "a", position: { x: 0, y: 0 }, data: {} },
  { id: "b", position: { x: 20, y: 20 }, data: {} },
  { id: "c", position: { x: 400, y: 0 }, data: {} },
];

function renderStacks(
  options: {
    collapsed?: boolean;
    showEdges?: boolean;
    drop?: Record<string, unknown> | null;
    overrides?: Record<string, unknown>;
  } = {},
) {
  const document = makeDocument(options.collapsed ?? true);
  const ui = {
    document,
    disabled: false,
    stackDropFeedback: options.drop ?? null,
    onToggleStackCollapsed: (id: string) => calls.push(`toggle:${id}`),
    onSelectStackMember: (id: string) => calls.push(`select:${id}`),
    onSaveNodes: (ids: string[]) => calls.push(`save:${ids.join(",")}`),
    onAddStackMembers: (id: string) => calls.push(`add:${id}`),
    onRemoveStackMembers: (id: string) => calls.push(`remove:${id}`),
    onUnstack: (id: string) => calls.push(`unstack:${id}`),
    ...options.overrides,
  };
  return render(
    React.createElement(
      NodeFlowUIProvider,
      { value: ui as never },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          ReactFlow,
          {
            nodes: rfNodes,
            edges: [],
            fitView: false,
          },
          React.createElement(NodeFlowStackCards, {
            ...(options.showEdges === undefined ? {} : { showEdges: options.showEdges }),
          } as never),
        ),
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

test("renders a collapsed stack card with title, count and member thumbs", () => {
  const { container } = renderStacks();
  const card = container.querySelector(".nf-stack-card") as HTMLButtonElement;
  assert.ok(card);
  assert.match(card.textContent ?? "", new RegExp(nodeFlowEn.stack.title));
  assert.match(card.textContent ?? "", /2 nodes/);
  assert.equal(
    card.getAttribute("aria-label"),
    `${nodeFlowEn.stack.title} · ${nodeFlowEn.stack.expand}`,
  );
  assert.equal(container.querySelectorAll(".nf-stack-thumb").length >= 2, true);
});

test("clicking the collapsed card toggles the stack", () => {
  const { container } = renderStacks();
  fireEvent.click(container.querySelector(".nf-stack-card") as Element);
  assert.deepEqual(calls, ["toggle:s1"]);
});

test("drop feedback marks the card and shows a hint", () => {
  const { container } = renderStacks({
    drop: { stackId: "s1", eligible: true, acceptedCount: 1, reason: null },
  });
  const card = container.querySelector(".nf-stack-card") as HTMLElement;
  assert.equal(card.dataset.dropTarget, "true");
  assert.equal(card.dataset.dropCount, "1");
  const hint = screen.getByRole("status");
  assert.match(hint.textContent ?? "", /release/i);
});

test("invalid drop feedback marks the card invalid", () => {
  const { container } = renderStacks({
    drop: { stackId: "s1", eligible: false, acceptedCount: 0, reason: "stacked" },
  });
  const card = container.querySelector(".nf-stack-card") as HTMLElement;
  assert.equal(card.dataset.dropInvalid, "true");
  assert.equal(card.dataset.dropReason, "stacked");
});

test("collapsed stacks draw one proxy edge for the external edge only", () => {
  const { container } = renderStacks();
  const proxies = container.querySelectorAll(".nf-stack-proxy-edges path");
  assert.equal(proxies.length, 1);
});

test("showEdges=false hides the proxy edges", () => {
  const { container } = renderStacks({ showEdges: false });
  assert.equal(container.querySelectorAll(".nf-stack-proxy-edges path").length, 0);
});

test("an expanded stack shows its gallery, footer actions and member selection", () => {
  const { container } = renderStacks({ collapsed: false });
  const gallery = container.querySelector(".nf-stack-gallery") as HTMLElement;
  assert.ok(gallery);
  assert.equal(gallery.getAttribute("aria-label"), nodeFlowEn.stack.galleryTitle);
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.selection.save }));
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.stack.collapse }));
  const member = container.querySelector(".nf-stack-member") as Element | null;
  assert.ok(member);
  fireEvent.click(member);
  assert.deepEqual(calls, ["select:a"]);
});

test("the expanded footer exposes its actions and collapses the stack", () => {
  renderStacks({ collapsed: false });
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.selection.save }));
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.selection.download }));
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.stack.removeMembers }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.stack.collapse }));
  assert.deepEqual(calls, ["toggle:s1"]);
});
