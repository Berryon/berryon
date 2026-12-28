import { type ByokProviderId, type ByokProviderStatus, ERROR_CODES } from "@repo/shared";
import { toast } from "sonner";
import { i18n } from "@/i18n";

export type ApiKeyNeed = "chat" | "media";

export const CHAT_KEY_PROVIDERS: readonly ByokProviderId[] = ["openai", "anthropic", "deepseek"];
export const MEDIA_KEY_PROVIDERS: readonly ByokProviderId[] = ["apimart", "fal"];

export function isProviderReady(status: ByokProviderStatus) {
  return status.configuredByServer || (status.configuredByUser && !status.decryptFailed);
}

export function getApiKeyReadiness(providers: readonly ByokProviderStatus[]) {
  const ready = new Set(providers.filter(isProviderReady).map((status) => status.provider));
  return {
    chat: CHAT_KEY_PROVIDERS.some((provider) => ready.has(provider)),
    media: MEDIA_KEY_PROVIDERS.some((provider) => ready.has(provider)),
  };
}

export function getApiKeyNeed(code: string | null | undefined): ApiKeyNeed | null {
  if (code === ERROR_CODES.LLM_KEY_REQUIRED) return "chat";
  if (code === ERROR_CODES.MEDIA_KEY_REQUIRED) return "media";
  return null;
}

export function isApiKeyError(error: unknown) {
  return getApiKeyNeed((error as { code?: string } | null)?.code) !== null;
}

export function getApiKeyCopy(need: ApiKeyNeed, details?: Record<string, unknown>) {
  if (need === "chat")
    return { title: i18n.t("common:apiKeys.chatTitle"), message: i18n.t("common:apiKeys.chat") };
  let message = i18n.t("common:apiKeys.media");
  if (details?.provider === "fal") message = i18n.t("common:apiKeys.fal");
  if (details?.provider === "apimart") message = i18n.t("common:apiKeys.apimart");
  return { title: i18n.t("common:apiKeys.mediaTitle"), message };
}

let openSettings: (() => void) | null = null;

export function registerApiKeySettings(open: () => void) {
  openSettings = open;
  return () => {
    if (openSettings === open) openSettings = null;
  };
}

export function openApiKeySettings() {
  openSettings?.();
}

let keyToast: string | number | undefined;

export function showApiKeyToast(need: ApiKeyNeed, details?: Record<string, unknown>) {
  const { title, message } = getApiKeyCopy(need, details);
  setTimeout(() => {
    for (const item of toast.getToasts()) {
      if (item.id === keyToast || ("title" in item && item.title === message))
        toast.dismiss(item.id);
    }
    keyToast = toast.warning(title, {
      description: message,
      duration: 12_000,
      action: { label: i18n.t("common:apiKeys.add"), onClick: openApiKeySettings },
    });
  }, 0);
}
