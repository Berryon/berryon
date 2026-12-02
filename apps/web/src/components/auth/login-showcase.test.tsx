import assert from "node:assert/strict";
import { after, afterEach, test } from "node:test";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { auth } from "@/locales/en/auth";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { LoginShowcase } = await import("./login-showcase");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { auth } } });
afterEach(cleanup);
after(dom.restore);

function renderStory(desktop: boolean, reduced = false) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => {
      const media = initialMatchMedia(query);
      Object.defineProperty(media, "matches", {
        configurable: true,
        value: query.includes("min-width") ? desktop : reduced,
      });
      return media;
    },
  });
  return render(React.createElement(I18nextProvider, { i18n }, React.createElement(LoginShowcase)));
}

const initialMatchMedia = window.matchMedia.bind(window);
afterEach(() =>
  Object.defineProperty(window, "matchMedia", { configurable: true, value: initialMatchMedia }),
);

test("desktop requests one priority still then advances when the next still loads", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { container } = renderStory(true);
  assert.equal(container.querySelectorAll("img").length, 1);
  assert.equal(container.querySelector("img")?.getAttribute("fetchpriority"), "high");
  const selected = () =>
    container.querySelector('[data-visible="true"]')?.getAttribute("data-slide");
  await act(async () => t.mock.timers.tick(6499));
  assert.equal(container.querySelectorAll("img").length, 1);
  await act(async () => t.mock.timers.tick(1));
  assert.equal(selected(), "mono");
  const next = container.querySelector('[data-slide="sill"] img');
  assert.ok(next);
  fireEvent.load(next);
  assert.equal(selected(), "sill");
  const section = container.querySelector("section");
  assert.ok(section);
  fireEvent.pointerOver(section);
  await act(async () => t.mock.timers.tick(6500));
  assert.equal(container.querySelector('[data-slide="garment"] img'), null);
});

test("reduced motion stays on MONO and selection works without starting video", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { container } = renderStory(true, true);
  await act(async () => t.mock.timers.tick(26000));
  assert.equal(container.querySelectorAll("img").length, 1);
  fireEvent.click(container.querySelectorAll("button")[3]);
  const poster = container.querySelector('[data-slide="tram"] img');
  assert.ok(poster);
  fireEvent.load(poster);
  assert.equal(
    container.querySelector('[data-visible="true"]')?.getAttribute("data-slide"),
    "tram",
  );
  assert.equal(container.querySelector("video"), null);
});

test("mobile mounts no showcase elements or media", () => {
  assert.equal(renderStory(false).container.childElementCount, 0);
});
