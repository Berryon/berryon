import assert from "node:assert/strict";
import test from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

installDomTestGlobals();

const React = await import("react");
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { ReleaseLaunchBarView } = await import("./release-launch-bar");

const labels = {
  en: "Seedream 5.5",
  "zh-CN": "Seedream 5.5",
  ja: "Seedream 5.5",
  ko: "Seedream 5.5",
};

function campaigns() {
  return [
    {
      id: "new",
      modelId: "seedream-5.5",
      label: labels,
      href: "/newest",
      startedAt: "2026-11-20T00:00:00.000Z",
      activeDays: 30,
    },
    {
      id: "old",
      modelId: "kling-v4-long-image",
      label: labels,
      href: "/oldest",
      startedAt: "2026-11-11T00:00:00.000Z",
      activeDays: 30,
    },
  ];
}

function renderBar() {
  return render(
    React.createElement(ReleaseLaunchBarView, {
      campaigns: campaigns(),
      locale: "en",
      onOpenDialog: () => {},
    }),
  );
}

function linkHref(container: HTMLElement) {
  return container.querySelector("a")?.getAttribute("href");
}

test("hovering the bar pauses the rotation", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { container } = renderBar();
  const aside = container.querySelector("aside");
  assert.ok(aside);

  fireEvent.mouseOver(aside);
  await act(async () => t.mock.timers.tick(6000));
  assert.equal(linkHref(container), "/newest", "paused bar keeps its current target");

  fireEvent.mouseOut(aside);
  await act(async () => t.mock.timers.tick(6000));
  assert.equal(linkHref(container), "/oldest");

  await act(async () => t.mock.timers.tick(6000));
  assert.equal(linkHref(container), "/newest", "the queue wraps instead of stopping");

  cleanup();
});

test("keyboard focus pauses the rotation", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { container } = renderBar();
  const button = container.querySelector("button");
  assert.ok(button);

  fireEvent.focus(button);
  await act(async () => t.mock.timers.tick(6000));
  assert.equal(linkHref(container), "/newest");

  cleanup();
});

test("focus moving between bar controls keeps the rotation paused", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { container } = renderBar();
  const link = container.querySelector("a");
  const dot = container.querySelector("button");
  assert.ok(link);
  assert.ok(dot);

  fireEvent.focus(link);
  fireEvent.blur(link, { relatedTarget: dot });
  await act(async () => t.mock.timers.tick(6000));
  assert.equal(linkHref(container), "/newest", "focus is still inside the bar");

  cleanup();
});

test("focus leaving the bar resumes the rotation", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { container } = renderBar();
  const link = container.querySelector("a");
  assert.ok(link);

  fireEvent.focus(link);
  fireEvent.blur(link, { relatedTarget: document.body });
  await act(async () => t.mock.timers.tick(6000));
  assert.equal(linkHref(container), "/oldest");

  cleanup();
});

test("a dot jumps to that announcement and keeps rotating", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { container } = renderBar();
  const dots = container.querySelectorAll("button");
  assert.equal(dots.length, 2);

  fireEvent.click(dots[1]);
  assert.equal(linkHref(container), "/oldest");

  await act(async () => t.mock.timers.tick(6000));
  assert.equal(linkHref(container), "/newest", "the queue keeps cycling from the selection");

  cleanup();
});

test("the outgoing slide leaves upward while the next one rises from below", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { container } = renderBar();
  const dots = container.querySelectorAll("button");

  fireEvent.click(dots[1]);

  const slides = container.querySelectorAll('[aria-live="off"] > span');
  const classes = [...slides].map((slide) => slide.getAttribute("class") ?? "");
  assert.ok(classes[1]?.includes("translate-y-0"), "the selected slide sits in place");
  assert.ok(classes[0]?.includes("-translate-y-full"), "the old slide is pushed out upward");
  assert.ok(!classes[0]?.includes("translate-y-0"), "the old slide does not stay in place");

  cleanup();
});

for (const locale of ["en", "zh-CN", "ja", "ko"] as const) {
  test(`public ${locale} announcement follows the selected model link; app keeps its dialog`, () => {
    const items = campaigns();
    const dialogCampaign = { ...items[1], href: "/seedream-5-5", target: "dialog" as const };
    let opened = 0;
    const props = {
      campaigns: [items[0], dialogCampaign],
      locale,
      onOpenDialog: () => {
        opened++;
      },
    };
    const { container, rerender } = render(React.createElement(ReleaseLaunchBarView, props));
    fireEvent.click(container.querySelectorAll("button")[1]);
    const link = container.querySelector("a");
    assert.ok(link);
    const expected = locale === "en" ? "/seedream-5-5" : `/${locale}/seedream-5-5`;
    assert.equal(link.getAttribute("href"), expected);
    assert.equal(fireEvent.click(link), true, "public click must not be cancelled");
    assert.equal(opened, 0);
    rerender(React.createElement(ReleaseLaunchBarView, { ...props, allowDialog: true }));
    assert.equal(fireEvent.click(link), false, "app handles its dialog campaign");
    assert.equal(opened, 1);
    cleanup();
  });
}
