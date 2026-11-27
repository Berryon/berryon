import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PassThrough } from "node:stream";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { createInstance } from "i18next";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToPipeableStream } from "react-dom/server";
import { I18nextProvider, initReactI18next, useTranslation } from "react-i18next";

const lazyNamespaces = ["projects", "starterCases", "assets", "brandKits", "review", "sharing"];

test("a cold canvas waits for descendant translations before initializing tldraw", async () => {
  const pending = new Map<string, (error: null, resource: object) => void>();
  const i18n = createInstance();
  await i18n
    .use({
      type: "backend" as const,
      init() {},
      read(_language: string, namespace: string, done: (error: null, resource: object) => void) {
        pending.set(namespace, done);
      },
    })
    .use(initReactI18next)
    .init({
      lng: "en",
      fallbackLng: false,
      ns: ["canvas", "common"],
      resources: { en: { canvas: {}, common: {} } },
      partialBundledLanguages: true,
    });

  const editorReadiness: boolean[] = [];
  const noop = () => {};
  const module = { exports: {} as { TldrawCanvas: React.ComponentType<object> } };
  const dependencies: Record<string, unknown> = {
    react: React,
    "react/jsx-runtime": jsxRuntime,
    "react-i18next": { useTranslation },
    "react-router": { useBlocker: () => ({ state: "unblocked" }) },
    "@repo/shared": { getBrandFont: () => ({ url: "font.woff2" }) },
    tldraw: {
      Tldraw: () => {
        editorReadiness.push(lazyNamespaces.every((ns) => i18n.hasResourceBundle("en", ns)));
        return null;
      },
    },
    "@/stores/use-ai-store": { useAIStore: () => ({ setProjectId: noop }) },
    "@/stores/use-agent-store": {
      useAgentStore: (select: (state: object) => unknown) =>
        select({ isOpen: true, agentPanelWidth: 400 }),
    },
    "@/stores/use-generation-task-store": { useGenerationTaskStore: () => noop },
    "@/providers/theme-provider": { useTheme: () => ({ resolvedTheme: "dark" }) },
    "@/lib/pending-generation-draft-storage": { hasPendingGenerationDraft: () => false },
    "@/lib/canvas-save-queue": { createCanvasSaveQueue: () => ({ isDirty: () => false }) },
    "@/hooks/use-prevent-browser-zoom": { usePreventBrowserZoom: noop },
    "./canvas-background-themes": { useCanvasBackgroundTheme: () => ({ theme: {} }) },
    "./chat-panel": { ChatPanel: () => null },
    "./canvas-media-preview": {
      CanvasMediaProvider: ({ children }: { children: React.ReactNode }) => children,
    },
  };
  runInNewContext(
    transformSync(readFileSync(new URL("./tldraw-canvas.tsx", import.meta.url), "utf8"), {
      loader: "tsx",
      format: "cjs",
      jsx: "automatic",
    }).code,
    { module, require: (name: string) => dependencies[name] ?? {} },
  );

  let shellReady!: () => void;
  let allReady!: () => void;
  let fail!: (error: unknown) => void;
  const shell = new Promise<void>((resolve) => {
    shellReady = resolve;
  });
  const complete = new Promise<void>((resolve, reject) => {
    allReady = resolve;
    fail = reject;
  });
  const stream = renderToPipeableStream(
    <I18nextProvider i18n={i18n}>
      <React.Suspense fallback={<span>Loading translations</span>}>
        <module.exports.TldrawCanvas />
      </React.Suspense>
    </I18nextProvider>,
    { onShellReady: shellReady, onAllReady: allReady, onError: fail, onShellError: fail },
  );
  stream.pipe(new PassThrough()).resume();
  try {
    await shell;
    assert.equal(
      editorReadiness.length,
      0,
      "tldraw must not mount while a descendant could suspend",
    );
    assert.deepEqual([...pending.keys()].sort(), [...lazyNamespaces].sort());
    for (const [namespace, resolve] of pending) {
      if (namespace !== "review" && namespace !== "sharing") resolve(null, {});
    }
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(editorReadiness.length, 0, "tldraw must wait for review and sharing translations");
    pending.get("review")!(null, {});
    pending.get("sharing")!(null, {});
    await complete;
    assert.ok(editorReadiness.length > 0);
    assert.ok(editorReadiness.every(Boolean));
  } finally {
    stream.abort();
  }
});
