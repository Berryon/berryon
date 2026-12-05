import assert from "node:assert/strict";
import { after, test } from "node:test";
import { within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { homeCanvasChatCopy } from "../../data/locales/home-canvas-chat";
import { MARKETING_LOCALES } from "../../lib/i18n";
import { HomeCanvasChat } from "./HomeCanvasChat";

const dom = installDomTestGlobals();
after(() => dom.restore());

test("generation example buttons belong to a named group in every homepage locale", () => {
  for (const locale of MARKETING_LOCALES) {
    const container = document.createElement("div");
    container.innerHTML = renderToStaticMarkup(<HomeCanvasChat locale={locale} />);
    const copy = homeCanvasChatCopy[locale];
    const group = within(container).getByRole("group", { name: copy.modeLabel });
    for (const mode of copy.modes) {
      assert.ok(
        within(group).getByRole("button", { name: mode.label, pressed: mode.id === "agent" }),
      );
    }
  }
});

test("the illustrative chat composer and close button do not accept input", () => {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(<HomeCanvasChat locale="en" />);
  const preview = within(container);
  const copy = homeCanvasChatCopy.en;
  assert.ok(preview.getByRole("textbox").matches(":disabled"));
  for (const name of [copy.closeLabel, copy.mentionLabel, copy.sendLabel]) {
    assert.ok(preview.getByRole("button", { name }).matches(":disabled"), name);
  }
});
