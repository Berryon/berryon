import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { FlowShowcaseSummary } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { showcase as enShowcase } from "@/locales/en/node-flow-showcase";
import { showcase as zhShowcase } from "@/locales/zh-CN/node-flow-showcase";

const dom = installDomTestGlobals();
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { FlowShowcaseCard } = await import("./flow-showcase-card");
const { MemoryRouter } = await import("react-router");
const { FlowShowcaseGrid } = await import("./flow-showcase-grid");

const resources = {
  en: { nodeFlow: { showcase: enShowcase } },
  "zh-CN": { nodeFlow: { showcase: zhShowcase } },
};
const i18n = createInstance();
await i18n.init({ lng: "en", fallbackLng: "en", resources });
const i18nZh = createInstance();
await i18nZh.init({ lng: "zh-CN", fallbackLng: "en", resources });

afterEach(cleanup);
after(() => dom.restore());

function makeShowcase(overrides: Partial<FlowShowcaseSummary> = {}): FlowShowcaseSummary {
  return {
    id: "00000000-0000-4000-8000-000000000010",
    copy: {
      en: {
        title: "Moss & Marrow",
        logline: "A felt fox carries the last lantern across a sleeping forest.",
        style: "Felt stop-motion",
        learnPoints: ["Character sheet wired into every shot"],
      },
      "zh-CN": {
        title: "苔与髓",
        logline: "一只毛毡狐狸提着最后一盏灯穿过沉睡的森林。",
        style: "毛毡定格",
        learnPoints: [],
      },
    },
    filmUrl: "https://cdn.example.com/film.mp4",
    coverUrl: "https://cdn.example.com/cover.webp",
    runtimeSeconds: 125,
    aspectRatio: "16:9",
    visibility: "admin",
    sortOrder: 0,
    nodeCount: 62,
    nodeTypeCounts: { text: 6, image: 28, video: 24, audio: 4, playlist: 0 },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function renderCard(
  showcase = makeShowcase(),
  locale = "en",
  onOpen: (showcase: FlowShowcaseSummary, trigger: HTMLButtonElement) => void = () => {},
) {
  return render(
    <I18nextProvider i18n={locale === "zh-CN" ? i18nZh : i18n}>
      <FlowShowcaseCard showcase={showcase} locale={locale} onOpen={onOpen} />
    </I18nextProvider>,
  );
}

function articleOf(card: HTMLElement): HTMLElement {
  const article = card.closest("article");
  assert.ok(article, "the card is an article");
  return article;
}

test("the card shows cover, runtime, style, title, logline and the node-count line", () => {
  const view = renderCard();
  const card = view.getByRole("button", { name: "Moss & Marrow" });
  const article = articleOf(card);
  const cover = article.querySelector("img");
  assert.ok(cover?.getAttribute("src")?.includes("cover.webp"));
  assert.ok(view.getByText("2:05"));
  assert.ok(view.getByText("Felt stop-motion"));
  assert.ok(view.getByText("A felt fox carries the last lantern across a sleeping forest."));
  assert.ok(view.getByText("24 video · 28 image · 6 text · 4 audio"));
  assert.ok(view.getByText("Admin only"));
  assert.equal(article.querySelector("video"), null, "idle cards load no video");
});

test("the title is a heading holding the only button; the rest is real content beside it", () => {
  const view = renderCard();
  const heading = view.getByRole("heading", { name: "Moss & Marrow" });
  assert.equal(heading.tagName, "H2", "the page <h1> owns level 1");
  const card = view.getByRole("button", { name: "Moss & Marrow" });
  assert.equal(card.parentElement, heading);
  const article = articleOf(card);
  assert.equal(article.querySelectorAll("button").length, 1);
  assert.equal(
    card.querySelector("div, p, h1, h2, h3, h4"),
    null,
    "the button holds only the title text",
  );
});

test("the button's accessible description carries logline, runtime, style, badge and counts", () => {
  const view = renderCard();
  const card = view.getByRole("button", { name: "Moss & Marrow" });
  const description = (card.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ");
  assert.match(description, /A felt fox carries the last lantern/);
  assert.match(description, /Runtime 2:05/);
  assert.match(description, /Felt stop-motion/);
  assert.match(description, /Admin only/);
  assert.match(description, /24 video · 28 image · 6 text · 4 audio/);
});

test("public showcases carry no admin badge", () => {
  const view = renderCard(makeShowcase({ visibility: "public" }));
  assert.equal(view.queryByText("Admin only"), null);
});

test("zh-CN renders localized copy, counts and the admin badge", () => {
  const view = renderCard(makeShowcase(), "zh-CN");
  assert.ok(view.getByText("苔与髓"));
  assert.ok(view.getByText("毛毡定格"));
  assert.ok(view.getByText("24 视频 · 28 图片 · 6 文本 · 4 音频"));
  assert.ok(view.getByText("仅管理员可见"));
});

test("copy falls back to English when a locale has no translation", () => {
  const base = makeShowcase();
  const view = renderCard(makeShowcase({ copy: { en: base.copy.en } }), "zh-CN");
  assert.ok(view.getByText("Moss & Marrow"));
});

test("focus plays the film muted and blur returns to the cover", () => {
  const view = renderCard();
  const card = view.getByRole("button", { name: "Moss & Marrow" });
  const article = articleOf(card);
  assert.equal(article.querySelector("video"), null);
  act(() => {
    fireEvent.focus(card);
  });
  const video = article.querySelector("video");
  assert.ok(video, "focus starts the preview");
  assert.equal(video.getAttribute("src"), "https://cdn.example.com/film.mp4");
  assert.equal(video.muted, true);
  assert.equal(video.getAttribute("preload"), "none");
  act(() => {
    fireEvent.blur(card);
  });
  assert.equal(article.querySelector("video"), null);
});

test("touch pointers do not start a preview, mouse pointers do", () => {
  const view = renderCard();
  const card = view.getByRole("button", { name: "Moss & Marrow" });
  const article = articleOf(card);
  act(() => {
    fireEvent.pointerEnter(card, { pointerType: "touch" });
  });
  assert.equal(article.querySelector("video"), null);
  act(() => {
    fireEvent.pointerEnter(card, { pointerType: "mouse" });
  });
  assert.ok(article.querySelector("video"));
  act(() => {
    fireEvent.pointerLeave(card, { pointerType: "mouse" });
  });
  assert.equal(article.querySelector("video"), null);
});

test("clicking stops the preview so the card does not decode behind the dialog", () => {
  const view = renderCard();
  const card = view.getByRole("button", { name: "Moss & Marrow" });
  const article = articleOf(card);
  act(() => {
    fireEvent.pointerEnter(card, { pointerType: "mouse" });
  });
  assert.ok(article.querySelector("video"));
  act(() => {
    fireEvent.click(card);
  });
  assert.equal(article.querySelector("video"), null);
});

test("focus restored after the dialog closes does not preview; the next Tab focus does", () => {
  const view = renderCard();
  const card = view.getByRole("button", { name: "Moss & Marrow" });
  const article = articleOf(card);
  act(() => {
    fireEvent.click(card); // opens the dialog; focus moves into it
    fireEvent.blur(card);
    fireEvent.focus(card); // the page restores focus to the trigger on close
  });
  assert.equal(article.querySelector("video"), null, "programmatic restoration stays on the cover");
  act(() => {
    fireEvent.blur(card);
    fireEvent.focus(card); // the user tabs back in
  });
  assert.ok(article.querySelector("video"), "keyboard focus still previews");
});

test("the preview releases its media element when it goes away", () => {
  const proto = HTMLVideoElement.prototype as unknown as Record<string, unknown>;
  const original = { pause: proto.pause, load: proto.load };
  const calls: string[] = [];
  proto.pause = function pause(this: HTMLVideoElement) {
    calls.push(`pause:${this.getAttribute("src")}`);
  };
  proto.load = function load(this: HTMLVideoElement) {
    calls.push(`load:${this.getAttribute("src")}`);
  };
  try {
    const view = renderCard();
    const card = view.getByRole("button", { name: "Moss & Marrow" });
    act(() => {
      fireEvent.pointerEnter(card, { pointerType: "mouse" });
    });
    assert.deepEqual(calls, []);
    act(() => {
      fireEvent.pointerLeave(card, { pointerType: "mouse" });
    });
    // Paused first, then the source is detached before load() so the browser drops the download.
    assert.deepEqual(calls, ["pause:https://cdn.example.com/film.mp4", "load:null"]);
  } finally {
    proto.pause = original.pause;
    proto.load = original.load;
  }
});

test("the preview still has its source after React StrictMode's simulated unmount", async () => {
  const { StrictMode } = await import("react");
  const view = render(
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <FlowShowcaseCard showcase={makeShowcase()} locale="en" onOpen={() => {}} />
      </I18nextProvider>
    </StrictMode>,
  );
  const card = view.getByRole("button", { name: "Moss & Marrow" });
  act(() => {
    fireEvent.focus(card);
  });
  const video = articleOf(card).querySelector("video");
  assert.ok(video, "focus starts the preview");
  // StrictMode runs the effect cleanup (source detached) and setup again on this live element.
  assert.equal(video.getAttribute("src"), "https://cdn.example.com/film.mp4");
});

test("clicking opens the showcase and passes the trigger back for focus restoration", () => {
  const opened: { id: string; trigger: HTMLButtonElement }[] = [];
  const view = renderCard(makeShowcase(), "en", (showcase, trigger) =>
    opened.push({ id: showcase.id, trigger }),
  );
  const card = view.getByRole("button", { name: "Moss & Marrow" });
  fireEvent.click(card);
  assert.equal(opened.length, 1);
  assert.equal(opened[0]?.trigger, card);
});

function renderGrid(props: Partial<Parameters<typeof FlowShowcaseGrid>[0]>) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <FlowShowcaseGrid
          items={undefined}
          loading={false}
          error={false}
          onRetry={() => {}}
          renderCard={(item) => <p key={item.id}>{item.copy.en.title}</p>}
          {...props}
        />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

test("the grid shows skeletons while loading", () => {
  const view = renderGrid({ loading: true });
  const status = view.getByRole("status");
  assert.equal(status.getAttribute("aria-busy"), "true");
  assert.equal(status.children.length, 6);
});

test("the grid shows the empty state", () => {
  const view = renderGrid({ items: [] });
  assert.ok(view.getByText("Start with a connected canvas"));
  assert.deepEqual(
    view.getAllByRole("link").map((link) => link.getAttribute("href")),
    ["/flows/new?starter=product", "/flows/new?starter=travel", "/flows/new?starter=narration"],
  );
});

test("the grid shows an error with a working retry", () => {
  let retries = 0;
  const view = renderGrid({ error: true, onRetry: () => retries++ });
  assert.ok(view.getByText("Couldn't load templates"));
  fireEvent.click(view.getByRole("button", { name: "Try again" }));
  assert.equal(retries, 1);
});

test("the grid renders cards, and keeps them visible if a refetch fails", () => {
  const view = renderGrid({ items: [makeShowcase()], error: true });
  assert.ok(view.getByText("Moss & Marrow"));
  assert.equal(view.queryByText("Couldn't load templates"), null);
});
