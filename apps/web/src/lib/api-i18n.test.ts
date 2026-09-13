import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./api.ts"), "utf8");

test("generation-limit copy loads its lazy namespace before showing a public-page error", () => {
  assert.match(
    source,
    /if \(isActiveGenerationLimitError\(errorCode\)\) \{\s+await i18n\.loadNamespaces\("canvas"\);/,
  );
});

test("content rejection shows one localized toast and never opens a dialog", async () => {
  const { runInNewContext } = await import("node:vm");
  const { transformSync } = await import("esbuild");
  const { common: zh } = await import("../locales/zh-CN/common");
  const { common: en } = await import("../locales/en/common");
  for (const locale of [zh, en]) {
    const toasts: string[] = [];
    let dialogs = 0;
    const module = { exports: {} as { api: { fetch: typeof fetch } } };
    const dependencies: Record<string, unknown> = {
      "@repo/api/client": { hcWithType: (_url: string, options: unknown) => options },
      "@repo/shared": { isPaywallError: () => false },
      sonner: { toast: { error: (message: string) => toasts.push(message) } },
      "../env": { env: { VITE_API_URL: "https://example.com" } },
      "../i18n": { i18n: { t: () => locale.errors.generationNotAllowed } },
      "../stores/use-recharge-store": { openRechargeDialog: () => dialogs++ },
      "../stores/use-subscription-store": { openSubscriptionDialog: () => dialogs++ },
      "./active-generation-limit": { isActiveGenerationLimitError: () => false },
    };
    runInNewContext(transformSync(source, { loader: "ts", format: "cjs" }).code, {
      module,
      require: (name: string) => dependencies[name] ?? {},
      fetch: async () =>
        Response.json(
          { success: false, error: { code: "GENERATION_CONTENT_BLOCKED", message: "Not allowed" } },
          { status: 403 },
        ),
    });
    await assert.rejects(module.exports.api.fetch("https://example.com/api/ai-images/generate"), {
      code: "GENERATION_CONTENT_BLOCKED",
      message: locale.errors.generationNotAllowed,
    });
    assert.deepEqual(toasts, [locale.errors.generationNotAllowed]);
    assert.equal(dialogs, 0);
  }
});
