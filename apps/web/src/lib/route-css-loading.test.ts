import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";

type LinkStub = {
  href?: string;
  rel?: string;
  as?: string;
  crossOrigin?: string;
  onload?: () => void;
  onerror?: () => void;
  relList: { supports: (rel: string) => boolean };
};

const css = ["https://cdn.berryon.ai/assets/route.css", "https://cdn.berryon.ai/assets/shared.css"];

for (const mode of ["development", "production"]) {
  // Exercise the installed patch in both builds; these helpers are not public package exports.
  const helpers = await import(
    new URL(`./dist/${mode}/lib/dom/ssr/links.js`, import.meta.resolve("react-router/package.json"))
      .href
  );

  for (const helper of ["prefetchRouteCss", "prefetchStyleLinks"]) {
    for (const event of ["onload", "onerror"] as const) {
      test(`${mode} ${helper} uses anonymous CORS and waits for ${event} before cleanup`, async (t) => {
        const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, "document");
        const inserted: LinkStub[] = [];
        const attached = new Set<LinkStub>();
        const removed: LinkStub[] = [];
        Object.defineProperty(globalThis, "document", {
          configurable: true,
          value: {
            querySelector: () => null,
            createElement: (tag: string): LinkStub => {
              assert.equal(tag, "link");
              return { relList: { supports: (rel) => rel === "preload" } };
            },
            head: {
              contains: (link: LinkStub) => attached.has(link),
              appendChild: (link: LinkStub) => {
                assert.equal(link.crossOrigin, "anonymous", "CORS is set before insertion");
                inserted.push(link);
                attached.add(link);
              },
              removeChild: (link: LinkStub) => {
                assert.ok(attached.delete(link));
                removed.push(link);
              },
            },
          },
        });
        t.after(() => {
          if (documentDescriptor) {
            Object.defineProperty(globalThis, "document", documentDescriptor);
          } else {
            Reflect.deleteProperty(globalThis, "document");
          }
        });

        let finished = false;
        const loading = helpers[helper]({ css }, {}).then(() => {
          finished = true;
        });

        assert.deepEqual(
          inserted.map(({ href, rel, as, crossOrigin }) => ({ href, rel, as, crossOrigin })),
          css.map((href) => ({
            href,
            rel: helper === "prefetchRouteCss" ? "stylesheet" : "preload",
            as: helper === "prefetchRouteCss" ? undefined : "style",
            crossOrigin: "anonymous",
          })),
        );
        await setImmediate();
        assert.equal(finished, false, "navigation must wait while CSS requests are pending");
        assert.equal(attached.size, css.length);
        assert.equal(removed.length, 0);

        assert.equal(typeof inserted[0][event], "function");
        inserted[0][event]?.();
        await setImmediate();
        assert.equal(finished, false, "one pending CSS request still blocks completion");
        assert.equal(attached.size, 1);
        assert.deepEqual(removed, [inserted[0]]);

        assert.equal(typeof inserted[1][event], "function");
        inserted[1][event]?.();
        await loading;
        assert.equal(finished, true);
        assert.equal(attached.size, 0);
        assert.deepEqual(removed, inserted);
      });
    }
  }
}
