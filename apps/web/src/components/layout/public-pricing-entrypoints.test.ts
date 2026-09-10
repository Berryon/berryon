import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getMainNavigation } from "../../../marketing/data";
import { accountCopy } from "../../../marketing/data/locales/account";
import { commonCopy } from "../../../marketing/data/locales/common";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { PublicFooter } from "./public-footer";
import { PublicHeader } from "./public-header";

test("public navigation preserves the marketing groups and routes pricing to its page", () => {
  for (const locale of MARKETING_LOCALES) {
    for (const component of [PublicHeader, PublicFooter]) {
      const html = renderToStaticMarkup(
        createElement(
          MemoryRouter,
          { initialEntries: [getLocalizedPath("/", locale)] },
          createElement(component),
        ),
      );
      assert.ok(html.includes(`href="${getLocalizedPath("/pricing", locale)}"`));
      assert.ok(html.includes('href="/app"'));
      if (component === PublicHeader) {
        const navigation = getMainNavigation(locale);
        for (const item of navigation) assert.ok(html.includes(item.label));
        assert.ok(html.includes(commonCopy[locale].nav.openCanvas));
        assert.ok(html.includes(accountCopy[locale].signIn));
        assert.ok(
          navigation.some((item) =>
            "links" in item ? item.links?.some((link) => link.href === "/#expand-canvas") : false,
          ),
        );
        assert.ok(
          navigation.some((item) =>
            "groups" in item
              ? item.groups?.some((group) =>
                  group.links.some((link) => link.href === "/image-compressor"),
                )
              : false,
          ),
        );
      }
    }
  }
});
