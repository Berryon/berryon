import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import type { SubjectRef } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { SubjectReferencePicker } = await import("./subject-reference-picker");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const canvasRefs: SubjectRef[] = [
  {
    mediaId: "m1",
    url: "https://media.berryon.art/one.png",
    mediaType: "image",
    width: 800,
    height: 400,
  },
  { mediaId: "m2", url: "https://media.berryon.art/two.mp4", mediaType: "video" },
];
const initialRefs: SubjectRef[] = [
  {
    mediaId: "m1",
    url: "https://media.berryon.art/old.png",
    mediaType: "image",
    width: 10,
    height: 10,
  },
  { mediaId: "m3", url: "https://media.berryon.art/three.png", mediaType: "image" },
];

const calls: string[] = [];
const confirmed: SubjectRef[][] = [];

function renderPicker(overrides: Record<string, unknown> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(SubjectReferencePicker, {
          open: true,
          initialRefs,
          canvasRefs,
          onOpenChange: (open: boolean) => calls.push(`open:${open}`),
          onConfirm: (refs: SubjectRef[]) => {
            confirmed.push(refs);
          },
          ...overrides,
        } as never),
      ),
    ),
  );
}

function option(label: string) {
  return screen.getByRole("option", { name: label });
}

beforeEach(() => {
  calls.length = 0;
  confirmed.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("closed picker renders nothing", () => {
  const { container } = renderPicker({ open: false });
  assert.equal(container.querySelector("[role='dialog']"), null);
});

test("open picker lists canvas media with initial selection and canvas metadata", () => {
  renderPicker();
  assert.ok(screen.getByRole("dialog"));
  assert.ok(screen.getByText(nodeFlowEn.subject.pickerTitle));
  const options = screen.getAllByRole("option");
  assert.equal(options.length, 2);
  // m1 is initial-selected and keeps canvas dimensions.
  assert.equal(option("Image · 800×400 · 1").getAttribute("aria-selected"), "true");
  assert.equal(option("Video").getAttribute("aria-selected"), "false");
  assert.ok(screen.getAllByText(/2 references/).length > 0);
});

test("toggling an option selects and deselects it", () => {
  renderPicker();
  fireEvent.click(option("Video"));
  assert.equal(option("Video · 3").getAttribute("aria-selected"), "true");
  assert.match(screen.getByRole("dialog").textContent ?? "", /3 references/);
  fireEvent.click(option("Video · 3"));
  assert.equal(screen.queryByRole("option", { name: "Video · 3" }), null);
  assert.match(screen.getByRole("dialog").textContent ?? "", /2 references/);
});

test("moving a selected reference changes the order confirmed", async () => {
  renderPicker();
  fireEvent.click(option("Video"));
  fireEvent.click(screen.getByRole("button", { name: `${nodeFlowEn.subject.moveUp} Video` }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.subject.confirm }));
  assert.equal(confirmed.length, 1);
  assert.deepEqual(
    confirmed[0]?.map((ref) => ref.mediaId),
    ["m1", "m2", "m3"],
  );
  assert.deepEqual(calls, ["open:false"]);
});

test("removing a selected reference updates the count", () => {
  renderPicker();
  fireEvent.click(screen.getByRole("button", { name: `${nodeFlowEn.subject.remove} Image` }));
  // The removed ref is m3 (label "Image"); m1 keeps its canvas dimensions and stays selected.
  assert.equal(screen.queryByRole("button", { name: `${nodeFlowEn.subject.remove} Image` }), null);
  assert.ok(screen.getByRole("button", { name: `${nodeFlowEn.subject.remove} Image · 800×400` }));
  assert.match(screen.getByRole("dialog").textContent ?? "", /1 references/);
});

test("the reference limit disables unselected options until a slot frees up", () => {
  renderPicker({ maxRefs: 1 });
  const options = screen.getAllByRole("option");
  assert.equal(options.length, 2);
  assert.equal((option("Video") as HTMLButtonElement).disabled, true);
  assert.match(screen.getByRole("dialog").textContent ?? "", /1 reference/);
  // Removing the selected reference frees the slot so another option becomes selectable.
  fireEvent.click(option("Image · 800×400 · 1"));
  assert.equal((option("Video") as HTMLButtonElement).disabled, false);
  fireEvent.click(option("Video"));
  assert.equal(option("Video · 1").getAttribute("aria-selected"), "true");
  assert.equal((option("Image · 800×400") as HTMLButtonElement).disabled, true);
});

test("cancel closes without confirming", () => {
  renderPicker();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.subject.cancel }));
  assert.deepEqual(calls, ["open:false"]);
  assert.deepEqual(confirmed, []);
});
