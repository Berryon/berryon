import assert from "node:assert/strict";
import test from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { canvas } = await import("@/locales/en/canvas");
const { AgentInspiration, InspirationComposer } = await import("./agent-inspiration");

test("the user can combine roles without a live thumbnail, insert once and deselect", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { canvas } } });
  const applied: string[] = [];
  const notes = {
    label: "Studio",
    light: "Side light",
    composition: "Offset",
    palette: "Azure",
    material: "Paper",
  };
  const cards = ["Studio", "Autumn"].map((label, sourceIndex) => ({
    id: crypto.randomUUID(),
    sourceIndex,
    notes: { ...notes, label },
  }));
  const sources = cards.map((x) => ({
    title: x.notes.label,
    url: `https://example.com/${x.sourceIndex}`,
  }));
  const view = render(
    <I18nextProvider i18n={i18n}>
      <InspirationComposer.Provider
        value={(text) => {
          applied.push(text);
          return true;
        }}
      >
        <AgentInspiration
          search={{ cards, sources, retrievedAt: new Date().toISOString(), mode: "text_to_image" }}
        />
      </InspirationComposer.Provider>
    </I18nextProvider>,
  );
  const button = (name: string) => view.getByRole("button", { name });
  fireEvent.click(button("Studio"));
  fireEvent.click(button("Autumn"));
  fireEvent.click(view.getAllByRole("button", { name: "Color" })[1]);
  assert.equal(applied.length, 0);
  fireEvent.click(button("Add direction to prompt"));
  assert.match(applied[0], /Side light.*Azure/);
  assert.doesNotMatch(applied[0], /https|Offset/);
  fireEvent.click(button("Autumn"));
  fireEvent.click(button("Studio"));
  assert.equal(view.queryByText("Add direction to prompt"), null);
  cleanup();
  dom.restore();
});
