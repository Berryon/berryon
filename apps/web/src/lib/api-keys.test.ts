import assert from "node:assert/strict";
import test from "node:test";
import type { ByokProviderId, ByokProviderStatus } from "@repo/shared";
import { toast } from "sonner";
import { i18n } from "@/i18n";
import {
  getAiSteps,
  getApiKeyNeed,
  getApiKeyReadiness,
  getDesktopAiNeed,
  openApiKeySettings,
  openApiKeySettingsWhenReady,
  registerApiKeySettings,
  runAiStep,
  showApiKeyToast,
} from "./api-keys.ts";
import {
  installDesktopAccount,
  signedInAccount,
  signedOutAccount,
} from "./desktop-account-test-harness.ts";
import { installDomTestGlobals } from "./dom-test-setup.ts";

function status(
  provider: ByokProviderId,
  patch: Partial<ByokProviderStatus> = {},
): ByokProviderStatus {
  return {
    provider,
    configuredByUser: false,
    configuredByServer: false,
    keyPreview: null,
    baseUrl: null,
    model: null,
    ...patch,
  };
}

test("personal and server keys both count", () => {
  assert.deepEqual(getApiKeyReadiness([status("openai"), status("fal")]), {
    chat: false,
    media: false,
  });
  assert.deepEqual(
    getApiKeyReadiness([
      status("deepseek", { configuredByServer: true }),
      status("apimart", { configuredByUser: true }),
    ]),
    { chat: true, media: true },
  );
});

test("a saved key that cannot be decrypted is not usable", () => {
  const broken = status("anthropic", { configuredByUser: true, decryptFailed: true });
  assert.equal(getApiKeyReadiness([broken]).chat, false);
  assert.equal(getApiKeyReadiness([{ ...broken, configuredByServer: true }]).chat, false);
});

test("only the key codes ask for a key", () => {
  assert.equal(getApiKeyNeed("LLM_KEY_REQUIRED"), "chat");
  assert.equal(getApiKeyNeed("MEDIA_KEY_REQUIRED"), "media");
  assert.equal(getApiKeyNeed("LLM_KEY_REJECTED"), "chatRejected");
  assert.equal(getApiKeyNeed("MEDIA_BALANCE_EMPTY"), "mediaBalance");
  assert.equal(getApiKeyNeed("SERVICE_UNAVAILABLE"), null);
  assert.equal(getApiKeyNeed(undefined), null);
});

test("an unmounted settings owner stops opening", () => {
  let opened = 0;
  const unregister = registerApiKeySettings(() => {
    opened += 1;
  });
  openApiKeySettings();
  unregister();
  openApiKeySettings();
  assert.equal(opened, 1);
});

test("one key notice survives a caller that clears and repeats the error", async () => {
  const message = i18n.t("common:apiKeys.media");
  const title = i18n.t("common:apiKeys.mediaTitle");
  const visible = () => toast.getToasts().map((item) => ("title" in item ? item.title : null));
  globalThis.requestAnimationFrame ??= (callback) => setTimeout(callback, 0) as unknown as number;
  for (let attempt = 0; attempt < 2; attempt++) {
    showApiKeyToast("media");
    toast.dismiss();
    toast.error(message);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.deepEqual(visible(), [title]);
  }
  toast.dismiss();
});

function withDesktop(run: (desktop: ReturnType<typeof installDesktopAccount>) => Promise<void>) {
  return async () => {
    const dom = installDomTestGlobals();
    const desktop = installDesktopAccount(signedInAccount);
    desktop.publish(signedInAccount);
    try {
      await run(desktop);
    } finally {
      toast.dismiss();
      desktop.remove();
      dom.restore();
    }
  };
}

test("each reason an AI run cannot start has its own next steps", () => {
  assert.deepEqual(getAiSteps(getApiKeyNeed("AI_SOURCE_REQUIRED")!), ["useCloud", "addKeys"]);
  assert.deepEqual(getAiSteps(getApiKeyNeed("CLOUD_BALANCE_EMPTY")!), ["topUp"]);
  assert.deepEqual(getAiSteps(getApiKeyNeed("CLOUD_SIGN_IN_REQUIRED")!), ["signIn"]);
  assert.deepEqual(getAiSteps(getApiKeyNeed("CLOUD_UNREACHABLE")!), []);
  assert.deepEqual(getAiSteps(getApiKeyNeed("CLOUD_FEATURE_UNAVAILABLE")!), ["openSettings"]);
  assert.equal(getDesktopAiNeed("MEDIA_KEY_REQUIRED"), null);
  assert.equal(getApiKeyNeed("INSUFFICIENT_BALANCE"), null);
});

test(
  "a low balance asks for a top-up only while Cloud pays",
  withDesktop(async (desktop) => {
    assert.equal(getApiKeyNeed("INSUFFICIENT_BALANCE"), "cloudBalance");
    desktop.publish({ ...signedInAccount, aiSource: "byok" });
    assert.equal(getApiKeyNeed("INSUFFICIENT_BALANCE"), null);
    await runAiStep("topUp");
    assert.deepEqual(desktop.calls, ["openTopUp"]);
  }),
);

test(
  "choosing keys switches the source before Settings opens",
  withDesktop(async (desktop) => {
    const seen: string[] = [];
    const unregister = registerApiKeySettings(() => seen.push(desktop.calls.join()));
    await runAiStep("addKeys");
    desktop.failing.add("setAiSource");
    await runAiStep("addKeys");
    unregister();
    assert.deepEqual(seen, ["setAiSource:byok"]);
  }),
);

test(
  "choosing Cloud while signed out signs in first",
  withDesktop(async (desktop) => {
    desktop.publish({ ...signedOutAccount, required: false });
    await runAiStep("useCloud");
    assert.deepEqual(desktop.calls, ["signIn"]);
    desktop.effects.signIn = () => desktop.publish({ ...signedInAccount, aiSource: null });
    await runAiStep("useCloud");
    assert.deepEqual(desktop.calls, ["signIn", "signIn", "setAiSource:cloud"]);
  }),
);

test("settings requested before the app mounts open once it does", () => {
  let opened = 0;
  const open = () => {
    opened += 1;
  };
  openApiKeySettingsWhenReady();
  registerApiKeySettings(open)();
  registerApiKeySettings(open)();
  assert.equal(opened, 1);
});
