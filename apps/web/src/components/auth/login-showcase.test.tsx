import assert from "node:assert/strict";
import { after, afterEach, test } from "node:test";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { auth } from "@/locales/en/auth";
import { auth as zhAuth } from "@/locales/zh-CN/auth";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { LoginShowcase } = await import("./login-showcase");
const i18n = createInstance();
await i18n.init({
  lng: "en",
  resources: { en: { auth }, "zh-CN": { auth: zhAuth } },
  interpolation: { escapeValue: false },
});
const zhI18n = i18n.cloneInstance({ lng: "zh-CN" });
const initialMatchMedia = window.matchMedia.bind(window);
afterEach(() => {
  cleanup();
  Object.defineProperty(window, "matchMedia", { configurable: true, value: initialMatchMedia });
});
after(dom.restore);

function renderStory(desktop: boolean, reduced = false, translation = i18n) {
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
  return render(
    React.createElement(I18nextProvider, { i18n: translation }, React.createElement(LoginShowcase)),
  );
}

function findStill(container: HTMLElement, filename: string) {
  const still = container.querySelector<HTMLImageElement>(`img[src$="/${filename}"]`);
  assert.ok(still, `${filename} is mounted`);
  return still;
}

test("desktop begins with the product still and keeps the current slide until the next is ready", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { container, getByRole, getByText, queryByText } = renderStory(true);
  const product = findStill(container, "product-after.webp");
  assert.equal(container.querySelectorAll("img").length, 1);
  assert.equal(product.getAttribute("fetchpriority"), "high");
  await act(async () => t.mock.timers.tick(6500));
  assert.equal(container.querySelectorAll("img").length, 1);

  fireEvent.load(product);
  const productBefore = findStill(container, "product-before.webp");
  assert.equal(productBefore.getAttribute("fetchpriority"), "low");
  fireEvent.load(productBefore);
  await act(async () => t.mock.timers.tick(6500));
  assert.equal(getByRole("button", { name: "SALT & STONE" }).getAttribute("aria-pressed"), "true");
  assert.equal(queryByText(auth.story.mono.prompt)?.closest("figure")?.hasAttribute("inert"), true);

  fireEvent.load(findStill(container, "mono-03a-profile.webp"));
  assert.equal(getByRole("button", { name: "MONO" }).getAttribute("aria-pressed"), "true");
  assert.equal(getByText(auth.story.mono.prompt).closest("figure")?.hasAttribute("inert"), false);
  assert.equal(getByText(auth.story.product.prompt).closest("figure")?.hasAttribute("inert"), true);

  fireEvent.pointerOver(getByRole("region", { name: auth.story.label }), { pointerType: "mouse" });
  await act(async () => t.mock.timers.tick(6500));
  assert.equal(container.querySelector('img[src$="/cover-after.webp"]'), null);
});

test("slide choices follow the approved order and a broken still leaves the previous frame visible", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { container, getAllByRole, getByRole } = renderStory(true);
  assert.deepEqual(
    getAllByRole("button").map((button) => button.getAttribute("aria-label")),
    [
      auth.story.product.title,
      auth.story.mono.title,
      auth.story.cover.title,
      auth.story.removal.title,
      auth.story.pause,
    ],
  );
  fireEvent.load(findStill(container, "product-after.webp"));

  await act(async () => t.mock.timers.tick(6500));
  fireEvent.error(findStill(container, "mono-03a-profile.webp"));
  assert.equal(getByRole("button", { name: "SALT & STONE" }).getAttribute("aria-pressed"), "true");
  await act(async () => t.mock.timers.tick(1000));
  fireEvent.load(findStill(container, "cover-after.webp"));
  assert.equal(getByRole("button", { name: "AVRELINE" }).getAttribute("aria-pressed"), "true");
});

test("the native range reveals the before image and resets when the slide returns", () => {
  const { container, getByRole, queryByRole } = renderStory(true, true);
  fireEvent.load(findStill(container, "product-after.webp"));
  assert.equal(queryByRole("slider"), null);
  fireEvent.load(findStill(container, "product-before.webp"));
  const range = getByRole("slider", { name: auth.story.compare }) as HTMLInputElement;
  assert.equal(range.value, "0");
  fireEvent.input(range, { target: { value: "78" } });
  assert.equal(range.getAttribute("aria-valuetext"), "78% before, 22% after");
  assert.equal(
    range.closest(".showcase-comparison")?.getAttribute("style"),
    "--showcase-before-share: 78%;",
  );

  fireEvent.click(getByRole("button", { name: "MONO" }));
  fireEvent.load(findStill(container, "mono-03a-profile.webp"));
  fireEvent.load(findStill(container, "mono-before.webp"));
  assert.equal(range.isConnected, false);
  fireEvent.click(getByRole("button", { name: "SALT & STONE" }));
  assert.equal((getByRole("slider") as HTMLInputElement).value, "0");
});

test("removal pins the cup once both photos load and leaves no slider", () => {
  const { container, getByRole, queryByRole } = renderStory(true);
  fireEvent.load(findStill(container, "product-after.webp"));
  fireEvent.click(getByRole("button", { name: auth.story.removal.title }));
  fireEvent.load(findStill(container, "removal-after.webp"));
  const removal = container.querySelector(".showcase-removal");
  assert.equal(removal?.getAttribute("data-animate"), "false");
  assert.equal(removal?.querySelector(".showcase-removal-cue"), null);

  fireEvent.load(findStill(container, "removal-before.webp"));
  assert.equal(removal?.getAttribute("data-animate"), "true");
  const cue = removal?.querySelector<HTMLElement>(".showcase-removal-cue");
  assert.ok(cue);
  assert.equal(cue.style.left, "75.2%");
  assert.ok(Math.abs(parseFloat(cue.style.top) - 67.3) < 0.01);
  assert.equal(queryByRole("slider"), null);
});

test("pausing a pending automatic transition keeps the visible slider until the user resumes", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { container, getByRole } = renderStory(true);
  fireEvent.load(findStill(container, "product-after.webp"));
  fireEvent.load(findStill(container, "product-before.webp"));
  await act(async () => t.mock.timers.tick(6500));
  const pending = findStill(container, "mono-03a-profile.webp");
  const slider = getByRole("slider");
  fireEvent.click(getByRole("button", { name: auth.story.pause }));
  fireEvent.load(pending);
  assert.equal(getByRole("slider"), slider);
  fireEvent.click(getByRole("button", { name: auth.story.resume }));
  assert.equal(getByRole("button", { name: "MONO" }).getAttribute("aria-pressed"), "true");
});

test("explicit selection retries a failed image in reduced motion", () => {
  const { container, getByRole } = renderStory(true, true);
  fireEvent.load(findStill(container, "product-after.webp"));
  const monoButton = getByRole("button", { name: "MONO" });
  fireEvent.click(monoButton);
  const failed = findStill(container, "mono-03a-profile.webp");
  fireEvent.error(failed);
  fireEvent.click(monoButton);
  const retry = findStill(container, "mono-03a-profile.webp");
  assert.notEqual(retry, failed);
  fireEvent.load(retry);
  assert.equal(monoButton.getAttribute("aria-pressed"), "true");
});

test("the pause button stops rotation until resumed", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { container, getByRole } = renderStory(true);
  fireEvent.load(findStill(container, "product-after.webp"));
  fireEvent.click(getByRole("button", { name: auth.story.pause }));
  await act(async () => t.mock.timers.tick(19500));
  assert.equal(container.querySelector('img[src$="/mono-03a-profile.webp"]'), null);
  fireEvent.click(getByRole("button", { name: auth.story.resume }));
  await act(async () => t.mock.timers.tick(6500));
  findStill(container, "mono-03a-profile.webp");
});

test("reduced motion keeps every result still, including the removal", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { container, getByRole } = renderStory(true, true);
  fireEvent.load(findStill(container, "product-after.webp"));
  fireEvent.load(findStill(container, "product-before.webp"));
  await act(async () => t.mock.timers.tick(26000));
  assert.equal(container.querySelectorAll("img").length, 2);
  assert.equal(container.querySelector("[data-animate]")?.getAttribute("data-animate"), "false");
  fireEvent.click(getByRole("button", { name: auth.story.removal.title }));
  fireEvent.load(findStill(container, "removal-after.webp"));
  fireEvent.load(findStill(container, "removal-before.webp"));
  const removal = container.querySelector(".showcase-removal");
  assert.equal(removal?.getAttribute("data-animate"), "false");
  assert.equal(removal?.querySelector(".showcase-removal-cue"), null);
});

test("mobile mounts no showcase elements or media", () => {
  assert.equal(renderStory(false).container.childElementCount, 0);
});

test("the Chinese showcase shows the approved prompts on all four slides", () => {
  const { container, getByRole, getByText } = renderStory(true, true, zhI18n);
  for (const [id, filename] of [
    ["product", "product-after.webp"],
    ["mono", "mono-03a-profile.webp"],
    ["cover", "cover-after.webp"],
    ["removal", "removal-after.webp"],
  ] as const) {
    const copy = zhAuth.story[id];
    fireEvent.click(getByRole("button", { name: copy.title }));
    fireEvent.load(findStill(container, filename));
    const bubble = getByText(copy.prompt);
    assert.ok(bubble.closest("figure")?.getAttribute("aria-label")?.startsWith(copy.title));
    assert.equal(bubble.closest("figure")?.getAttribute("aria-hidden"), "false");
  }
});
