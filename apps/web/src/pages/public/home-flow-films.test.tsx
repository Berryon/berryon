import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { i18nReady } from "@/i18n";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import HomeRoute from "./home";

test("home hides the Berryon Flow films showcase while Flow entries are offline", async () => {
  await i18nReady;
  for (const locale of MARKETING_LOCALES) {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={[getLocalizedPath("/", locale)]}>
        <HomeRoute />
      </MemoryRouter>,
    );
    assert.doesNotMatch(html, /home-flow-films/);
    assert.doesNotMatch(html, /Berryon Flow/i);
  }
});
