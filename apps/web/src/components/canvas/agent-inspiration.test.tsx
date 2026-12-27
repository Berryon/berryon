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
  const intents: unknown[] = [];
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
        value={(text, intent) => {
          intents.push(intent);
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
  assert.deepEqual(intents, [
    {
      kind: "plan",
      selections: [
        { cardId: cards[0].id, role: "light" },
        { cardId: cards[1].id, role: "palette" },
      ],
    },
  ]);
  assert.match(applied[0], /Side light.*Azure/);
  assert.doesNotMatch(applied[0], /https|Offset/);
  fireEvent.click(button("Autumn"));
  fireEvent.click(button("Studio"));
  assert.equal(view.queryByText("Add direction to prompt"), null);
  cleanup();
});

test("Chinese follow-ups keep the selected card and role in an English UI, including older cards", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { canvas } } });
  const notes = {
    label: "极简海报",
    light: "柔光",
    composition: "四周留白",
    palette: "黑白",
    material: "纸张",
  };
  const source = { title: "Poster", url: "https://example.org/poster" };
  for (const cardLanguage of ["zh", undefined, "en"] as const) {
    const applied: string[] = [];
    const view = render(
      <I18nextProvider i18n={i18n}>
        <InspirationComposer.Provider
          value={(text) => {
            applied.push(text);
            return true;
          }}
        >
          <AgentInspiration
            search={{
              cardLanguage,
              cards: [{ id: crypto.randomUUID(), sourceIndex: 1, notes }],
              sources: [source, source],
              retrievedAt: new Date().toISOString(),
              mode: "text_to_image",
            }}
          />
        </InspirationComposer.Provider>
      </I18nextProvider>,
    );
    const button = (name: string) => view.getByRole("button", { name });
    fireEvent.click(button("极简海报"));
    fireEvent.click(button("Add direction to prompt"));
    assert.match(
      applied[0],
      cardLanguage === "en" ? /Card 2 · Layout「四周留白」/ : /先别生图.*图 2 · 构图「四周留白」/s,
    );
    assert.doesNotMatch(applied[0], /柔光|https/);
    fireEvent.click(button("Preview 极简海报"));
    fireEvent.click(await view.findByRole("button", { name: "Find similar" }));
    assert.match(
      applied[1],
      cardLanguage === "en"
        ? /public keywords.*card 2.*极简海报/
        : /公开关键词.*图 2.*不要上传图片或生图.*极简海报/,
    );
    assert.equal(applied.length, 2);
    cleanup();
  }
  const view = render(
    <I18nextProvider i18n={i18n}>
      <InspirationComposer.Provider
        value={(text, intent) => {
          assert.equal(intent.kind, "similar");
          assert.match(text, /画像 1.*生成はしない/);
          return true;
        }}
      >
        <AgentInspiration
          search={{
            referenceLocale: "ja",
            cards: [{ id: crypto.randomUUID(), sourceIndex: 0, notes }],
            sources: [source],
            retrievedAt: new Date().toISOString(),
          }}
        />
      </InspirationComposer.Provider>
    </I18nextProvider>,
  );
  fireEvent.click(view.getByRole("button", { name: "Preview 极简海报" }));
  fireEvent.click(await view.findByRole("button", { name: "Find similar" }));
  assert.ok(view.getByText("Added to your draft. Review before sending."));
  cleanup();
  await new Promise((resolve) => setTimeout(resolve, 0));
  dom.restore();
});
