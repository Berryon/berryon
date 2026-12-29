import assert from "node:assert/strict";
import test from "node:test";
import type { ByokProviderId, ByokProviderStatus } from "@repo/shared";
import { toast } from "sonner";
import { i18n } from "@/i18n";
import {
  getApiKeyNeed,
  getApiKeyReadiness,
  openApiKeySettings,
  registerApiKeySettings,
  showApiKeyToast,
} from "./api-keys.ts";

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
