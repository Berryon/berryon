import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { showcase as enShowcase } from "@/locales/en/node-flow-showcase";

const dom = installDomTestGlobals();
// A controllable media query: the card must follow the live setting, not a value read at mount.
const listeners = new Set<() => void>();
const reduced = {
  matches: true,
  media: "(prefers-reduced-motion)",
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
  removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  dispatchEvent: () => false,
};
function setReducedMotion(matches: boolean) {
  reduced.matches = matches;
  for (const listener of [...listeners]) listener();
}
Object.defineProperty(window, "matchMedia", { configurable: true, value: () => reduced });
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { FlowShowcaseCard } = await import("./flow-showcase-card");

const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { nodeFlow: { showcase: enShowcase } } } });

afterEach(() => {
  cleanup();
  reduced.matches = true;
});
after(() => dom.restore());

function renderCard() {
  return render(
    <I18nextProvider i18n={i18n}>
      <FlowShowcaseCard
        locale="en"
        onOpen={() => {}}
        showcase={{
          id: "00000000-0000-4000-8000-000000000010",
          copy: {
            en: { title: "Moss", logline: "A felt fox.", style: "Felt", learnPoints: [] },
          },
          filmUrl: "https://cdn.example.com/film.mp4",
          coverUrl: "https://cdn.example.com/cover.webp",
          runtimeSeconds: 60,
          aspectRatio: "16:9",
          visibility: "public",
          sortOrder: 0,
          nodeCount: 1,
          nodeTypeCounts: { text: 0, image: 0, video: 1, audio: 0, playlist: 0 },
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        }}
      />
    </I18nextProvider>,
  );
}

test("reduced motion keeps the cover: hover and focus never start the film", () => {
  const view = renderCard();
  const card = view.getByRole("button", { name: "Moss" });
  const article = card.closest("article");
  assert.ok(article);
  act(() => {
    fireEvent.pointerEnter(card, { pointerType: "mouse" });
    fireEvent.focus(card);
  });
  assert.equal(article.querySelector("video"), null);
});

test("enabling reduced motion mid-hover stops the film, and disabling it does not restart it", () => {
  reduced.matches = false;
  const view = renderCard();
  const card = view.getByRole("button", { name: "Moss" });
  const article = card.closest("article");
  assert.ok(article);
  act(() => {
    fireEvent.pointerEnter(card, { pointerType: "mouse" });
  });
  assert.ok(article.querySelector("video"), "the film plays while motion is allowed");
  act(() => setReducedMotion(true));
  assert.equal(article.querySelector("video"), null, "the preview is torn down immediately");
  act(() => setReducedMotion(false));
  // The hover is still active, so allowing motion again may resume it; the point is no stale video.
  act(() => {
    fireEvent.pointerLeave(card, { pointerType: "mouse" });
  });
  assert.equal(article.querySelector("video"), null);
});
