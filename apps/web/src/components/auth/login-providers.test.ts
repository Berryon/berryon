import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import type * as LoginProvidersModule from "./login-providers";

type Element = React.ReactElement<Record<string, unknown>>;

const compiled = transformSync(
  readFileSync(new URL("./login-providers.tsx", import.meta.url), "utf8"),
  { loader: "tsx", format: "cjs", jsx: "automatic" },
).code;

function elements(node: React.ReactNode): Element[] {
  return React.Children.toArray(node).flatMap((child) =>
    React.isValidElement<Record<string, unknown>>(child)
      ? [child, ...elements(child.props.children as React.ReactNode)]
      : [],
  );
}

function createHarness(options: {
  now?: () => number;
  enabledFlag?: boolean;
  apiUrl?: string;
  fetchResult?: () => Promise<{ ok: boolean; json: () => Promise<{ data: { discord: boolean } }> }>;
}) {
  let fetches = 0;
  const module = { exports: {} as typeof LoginProvidersModule };
  const slots: unknown[] = [];
  let cursor = 0;
  let effects: Array<() => undefined | (() => void)> = [];

  const dependencies: Record<string, unknown> = {
    react: {
      ...React,
      useState: (initial: unknown) => {
        const index = cursor++;
        if (!(index in slots)) {
          slots[index] = typeof initial === "function" ? (initial as () => unknown)() : initial;
        }
        return [
          slots[index],
          (next: unknown) => {
            slots[index] =
              typeof next === "function"
                ? (next as (prev: unknown) => unknown)(slots[index])
                : next;
          },
        ];
      },
      useEffect: (callback: () => undefined | (() => void)) => {
        effects.push(callback);
      },
    },
    "react/jsx-runtime": jsxRuntime,
    "@phosphor-icons/react": { DiscordLogo: "DiscordLogo" },
    "@repo/api/client": {
      hcWithType: () => ({
        api: {
          "login-providers": {
            $get: async () => {
              fetches++;
              if (options.fetchResult) return options.fetchResult();
              return { ok: true, json: async () => ({ data: { discord: true } }) };
            },
          },
        },
      }),
    },
    "@/components/common/berryon-loader": { BerryonLoader: "output" },
    "@/env": {
      env: {
        VITE_DISCORD_LOGIN_ENABLED: options.enabledFlag ?? true,
        VITE_API_URL: options.apiUrl ?? "https://api.berryon.ai",
      },
    },
    "@/lib/utils": {
      cn: (...parts: Array<string | undefined | false>) => parts.filter(Boolean).join(" "),
    },
    "../ui/button": { Button: "button" },
  };

  runInNewContext(compiled, {
    Date: { now: options.now ?? Date.now },
    module,
    require: (name: string) => {
      assert.ok(name in dependencies, `Unexpected dependency: ${name}`);
      return dependencies[name];
    },
  });

  const render = (props: Parameters<typeof LoginProvidersModule.LoginProviders>[0]) => {
    cursor = 0;
    effects = [];
    const tree = module.exports.LoginProviders(props);
    return {
      nodes: elements(tree),
      runEffects: () => {
        const cleanups = effects.map((effect) => effect());
        effects = [];
        return () => {
          for (const cleanup of cleanups) cleanup?.();
        };
      },
    };
  };

  return {
    render,
    resetCache: module.exports.resetLoginProvidersCacheForTests,
    getFetches: () => fetches,
    resetSlots: () => {
      slots.length = 0;
    },
  };
}

test("renders Discord directly below Google at the same tier when enabled and caches availability", async () => {
  let now = 0;
  const harness = createHarness({
    now: () => now,
    enabledFlag: true,
    fetchResult: async () => ({ ok: true, json: async () => ({ data: { discord: true } }) }),
  });
  let clicked = 0;
  const props = {
    children: React.createElement(
      "button",
      { key: "google", type: "button" },
      "Continue with Google",
    ),
    discordLabel: "Continue with Discord",
    disabled: false,
    onDiscord: () => {
      clicked++;
    },
  };

  const first = harness.render(props);
  assert.equal(first.nodes.filter((n) => n.type === "button").length, 1);
  first.runEffects();
  await new Promise((resolve) => setTimeout(resolve, 0));

  const second = harness.render(props);
  const buttons = second.nodes.filter((n) => n.type === "button");
  assert.equal(buttons.length, 2);
  assert.ok(second.nodes.some((n) => n.type === "DiscordLogo"));
  (buttons[1].props.onClick as () => void)();
  assert.equal(clicked, 1);
  assert.equal(harness.getFetches(), 1);

  // Remounting reads the module cache immediately with no duplicate request.
  harness.resetSlots();
  const remount = harness.render(props);
  assert.equal(remount.nodes.filter((n) => n.type === "button").length, 2);
  remount.runEffects();
  assert.equal(harness.getFetches(), 1);

  now = 60_000;
  harness.resetSlots();
  const expired = harness.render(props);
  assert.equal(expired.nodes.filter((n) => n.type === "button").length, 1);
  expired.runEffects();
  harness.render(props).runEffects();
  assert.equal(harness.getFetches(), 2);
});

test("skips fetching when VITE_DISCORD_LOGIN_ENABLED is false and degrades cleanly on API failure", async () => {
  const disabled = createHarness({ enabledFlag: false });
  const view = disabled.render({
    children: React.createElement(
      "button",
      { key: "google", type: "button" },
      "Continue with Google",
    ),
    discordLabel: "Continue with Discord",
    disabled: false,
    onDiscord: () => {},
  });
  view.runEffects();
  await Promise.resolve();
  assert.equal(disabled.getFetches(), 0);
  assert.equal(view.nodes.filter((n) => n.type === "button").length, 1);

  const failed = createHarness({
    enabledFlag: true,
    fetchResult: async () => ({ ok: false, json: async () => ({ data: { discord: true } }) }),
  });
  const first = failed.render({
    children: React.createElement(
      "button",
      { key: "google", type: "button" },
      "Continue with Google",
    ),
    discordLabel: "Continue with Discord",
    disabled: false,
    onDiscord: () => {},
  });
  first.runEffects();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const afterFailure = failed.render({
    children: React.createElement(
      "button",
      { key: "google", type: "button" },
      "Continue with Google",
    ),
    discordLabel: "Continue with Discord",
    disabled: false,
    onDiscord: () => {},
  });
  assert.equal(afterFailure.nodes.filter((n) => n.type === "button").length, 1);
});
