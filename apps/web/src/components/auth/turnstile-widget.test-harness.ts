/**
 * Runs `turnstile-widget.tsx` in a fresh VM context with a scripted Turnstile SDK, DOM, and
 * fetch, so tests can drive the generation clearance flow deterministically.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { ApiError } from "@/lib/api";

const widgetSource = readFileSync(resolve(import.meta.dirname, "turnstile-widget.tsx"), "utf8");

export type ChallengeOptions = {
  appearance: string;
  execution: string;
  callback: (token: string) => void;
  "error-callback": (code: string) => void;
  "timeout-callback": () => void;
  "refresh-timeout": string;
};
type ClearanceExports = {
  ensureGenerationTurnstileClearance: (
    siteKey: string,
    apiUrl: string,
    refresh?: boolean,
  ) => Promise<void>;
  preloadGenerationTurnstile: (apiUrl: string) => Promise<void>;
  GenerationVerificationTimeoutError: new () => Error;
  GenerationVerificationError: new (code?: string) => Error & { readonly code?: string };
};
const widgetCode = transformSync(widgetSource, {
  loader: "tsx",
  format: "cjs",
  jsx: "automatic",
}).code;
export const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

export function browserHarness(renderFailure?: { code: string | number } | { error: Error }) {
  const scripts: (EventTarget & { id: string; remove: () => void })[] = [];
  const containers: { remove: () => void }[] = [];
  const widgets: ChallengeOptions[] = [];
  const removedWidgets: string[] = [];
  const containerRemovals: unknown[] = [];
  const executedWidgets: string[] = [];
  const resetWidgets: string[] = [];
  const retryDelays: number[] = [];
  const pendingRetries = new Set<ReturnType<typeof setTimeout>>();
  const registry = new Map<
    string,
    { options: ChallengeOptions; retryTimer?: ReturnType<typeof setTimeout> }
  >();
  const requests: RequestInit[] = [];
  const sdkFailure = (code: string | number, index = 0) => {
    const id = `widget-${index + 1}`;
    const widget = registry.get(id)!;
    widget.options["error-callback"](String(code));
    // Cached SDK schedules after the app callback; numeric 200100 skips ordinary retry.
    if (code === 200100) return;
    const delay = code === 300030 || code === 300031 ? 0 : 10_000;
    retryDelays.push(delay);
    // The SDK keeps one pending retry per widget; a new failure replaces the previous one.
    if (widget.retryTimer !== undefined) {
      clearTimeout(widget.retryTimer);
      pendingRetries.delete(widget.retryTimer);
    }
    widget.retryTimer = setTimeout(() => {
      pendingRetries.delete(widget.retryTimer!);
      resetWidgets.push(id);
      assert.ok(registry.has(id), "Nothing to reset found for provided container");
    }, delay);
    pendingRetries.add(widget.retryTimer);
  };
  const turnstile = {
    render: (_container: unknown, options: ChallengeOptions) => {
      if (renderFailure && "error" in renderFailure) throw renderFailure.error;
      widgets.push(options);
      const id = `widget-${widgets.length}`;
      registry.set(id, { options });
      if (renderFailure && "code" in renderFailure) sdkFailure(renderFailure.code);
      return id;
    },
    execute: (id: string) => executedWidgets.push(id),
    remove: (id: string) => {
      removedWidgets.push(id);
      const retryTimer = registry.get(id)?.retryTimer;
      if (retryTimer !== undefined) {
        clearTimeout(retryTimer);
        pendingRetries.delete(retryTimer);
      }
      registry.delete(id);
    },
  };
  const window: { turnstile?: typeof turnstile } = { turnstile };
  const expired = () => ({
    ok: true,
    json: async () => ({ success: true, data: { active: false } }),
  });
  const active = () => ({
    ok: true,
    json: async () => ({
      success: true,
      data: { active: true, expiresAt: new Date(Date.now() + 600_000).toISOString() },
    }),
  });
  let respond = async (
    _init: RequestInit,
  ): Promise<{ ok: boolean; json: () => Promise<unknown> }> => expired();
  const module = { exports: {} };
  runInNewContext(widgetCode, {
    module,
    require: (name: string) => {
      if (name === "react") return { forwardRef: (value: unknown) => value };
      if (name === "@/lib/api") return { ApiError };
      if (name === "@/lib/request-integrity") {
        return {
          fetchWithRequestIntegrity: (_url: URL, init: RequestInit) => {
            requests.push(init);
            return respond(init);
          },
        };
      }
      if (name === "@/i18n") {
        return {
          i18n: {
            t: (key: string) => {
              const messages: Record<string, string> = {
                "common:errors.generationVerificationFailed":
                  "Verification failed. Please try again.",
                "common:errors.generationVerificationClock":
                  "Check your device date and time, then refresh the page and try again.",
              };
              assert.ok(key in messages, `Unexpected translation key: ${key}`);
              return messages[key];
            },
          },
        };
      }
      return {};
    },
    window,
    document: {
      getElementById: () => scripts[0] ?? null,
      createElement: (tag: string) => {
        if (tag === "script") {
          const script = Object.assign(new EventTarget(), {
            id: "",
            remove: () => scripts.splice(scripts.indexOf(script), 1),
          });
          return script;
        }
        const container = {
          remove: () => {
            containerRemovals.push(container);
            const index = containers.indexOf(container);
            if (index !== -1) containers.splice(index, 1);
          },
        };
        return container;
      },
      head: { appendChild: (script: (typeof scripts)[number]) => scripts.push(script) },
      body: { appendChild: (container: (typeof containers)[number]) => containers.push(container) },
    },
    fetch: (_url: URL, init: RequestInit) => {
      requests.push(init);
      return respond(init);
    },
    setTimeout,
    clearTimeout,
    queueMicrotask,
    Date,
    URL,
    AbortController,
    AbortSignal: { any: undefined },
    Error,
  });
  const exports = module.exports as ClearanceExports;
  return {
    ...exports,
    start: () => exports.ensureGenerationTurnstileClearance("site-key", "https://example.com"),
    scripts,
    containers,
    widgets,
    removedWidgets,
    containerRemovals,
    executedWidgets,
    resetWidgets,
    retryDelays,
    pendingRetries,
    registry,
    sdkFailure,
    requests,
    window,
    turnstile,
    active,
    expired,
    respond: (response: typeof respond) => {
      respond = response;
    },
  };
}

export function stall(signal: AbortSignal) {
  return new Promise<never>((_resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}
