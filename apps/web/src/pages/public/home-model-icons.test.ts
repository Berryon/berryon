import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { createElement, type ReactNode } from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

const code = transformSync(
  `${readFileSync(new URL("./home.tsx", import.meta.url), "utf8")}\nexport { ModelMarquee };`,
  {
    loader: "tsx",
    format: "cjs",
    jsx: "automatic",
    supported: { "dynamic-import": false },
  },
).code;

type Resolver = (id: string) => { Mono: () => ReactNode };

function createMarquee(importError?: Error) {
  let resolver: Resolver | undefined;
  let effect: () => void = () => {};
  let updates = 0;
  const reports: { error: unknown; context: unknown }[] = [];
  const module = {
    exports: {} as { ModelMarquee: (props: { label: string; eyebrow: string }) => ReactNode },
  };
  runInNewContext(code, {
    module,
    require(name: string) {
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "react") {
        return {
          useState: () => [
            resolver,
            (update: (previous: Resolver | undefined) => Resolver) => {
              resolver = update(resolver);
              updates++;
            },
          ],
          useEffect: (callback: typeof effect) => {
            effect = callback;
          },
        };
      }
      if (name === "@/lib/model-icons") {
        if (importError) throw importError;
        return {
          getModelIcon: (id: string) => ({
            Mono: () => createElement("svg", { "data-model-icon": id }),
          }),
        };
      }
      if (name === "@/lib/sentry") {
        return {
          captureException: (error: unknown, context: unknown) => reports.push({ error, context }),
        };
      }
      if (name.endsWith("/launch-intent")) return { encodeLaunchIntent: () => "intent" };
      return {};
    },
  });
  return {
    render: () =>
      renderToStaticMarkup(
        module.exports.ModelMarquee({
          label: "Available generation models",
          eyebrow: "Compare image models side by side",
        }),
      ),
    runEffect: () => effect(),
    reports,
    getUpdates: () => updates,
  };
}

function assertModelNames(html: string) {
  for (const name of [
    "GPT Image 2.6 Flare",
    "GPT Image 2.5",
    "GPT Image 2",
    "Nano Banana 2",
    "Seedream 5 Pro",
    "Flux 2 Pro",
    "Midjourney 8.2",
  ]) {
    assert.equal(html.split(`<span>${name}</span>`).length - 1, 1, name);
  }
}

test("homepage model names remain visible while icons load and icons render on success", async () => {
  const marquee = createMarquee();
  const pending = marquee.render();
  assertModelNames(pending);
  assert.match(pending, /<section[^>]*aria-label="Available generation models"/);
  assert.match(pending, /data-testid="home-model-marquee"[^>]*tabindex="0"/);
  assert.doesNotMatch(pending, /data-model-icon/);
  marquee.runEffect();
  await new Promise<void>((resolve) => setImmediate(resolve));
  const loaded = marquee.render();
  assertModelNames(loaded);
  assert.equal((loaded.match(/data-model-icon=/g) ?? []).length, 7);
  assert.equal(marquee.getUpdates(), 1);
  assert.deepEqual(marquee.reports, []);
});

test("homepage reports the original icon import error once and keeps its model names", async () => {
  const error = new TypeError("Failed to fetch dynamically imported module: model-icons.js");
  const marquee = createMarquee(error);
  const pending = marquee.render();
  marquee.runEffect();
  await new Promise<void>((resolve) => setImmediate(resolve));
  const failed = marquee.render();
  assertModelNames(failed);
  assert.equal(failed, pending);
  assert.equal(marquee.getUpdates(), 0);
  assert.equal(marquee.reports.length, 1);
  assert.equal(marquee.reports[0]?.error, error);
  assert.equal(
    JSON.stringify(marquee.reports[0]?.context),
    JSON.stringify({ tags: { component: "ModelMarquee" } }),
  );
});
