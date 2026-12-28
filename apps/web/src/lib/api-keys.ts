import { type ByokProviderId, type ByokProviderStatus, ERROR_CODES } from "@repo/shared";
import { toast } from "sonner";
import { i18n } from "@/i18n";

const NEED_BY_CODE = {
  [ERROR_CODES.LLM_KEY_REQUIRED]: "chat",
  [ERROR_CODES.MEDIA_KEY_REQUIRED]: "media",
  [ERROR_CODES.LLM_KEY_REJECTED]: "chatRejected",
  [ERROR_CODES.MEDIA_KEY_REJECTED]: "mediaRejected",
  [ERROR_CODES.LLM_BALANCE_EMPTY]: "chatBalance",
  [ERROR_CODES.MEDIA_BALANCE_EMPTY]: "mediaBalance",
} as const;

export type ApiKeyNeed = (typeof NEED_BY_CODE)[keyof typeof NEED_BY_CODE];

export const CHAT_KEY_PROVIDERS: readonly ByokProviderId[] = ["openai", "anthropic", "deepseek"];
export const MEDIA_KEY_PROVIDERS: readonly ByokProviderId[] = ["apimart", "fal"];

export function isProviderReady(status: ByokProviderStatus) {
  return !status.decryptFailed && (status.configuredByServer || status.configuredByUser);
}

export function getApiKeyReadiness(providers: readonly ByokProviderStatus[]) {
  const ready = new Set(providers.filter(isProviderReady).map((status) => status.provider));
  return {
    chat: CHAT_KEY_PROVIDERS.some((provider) => ready.has(provider)),
    media: MEDIA_KEY_PROVIDERS.some((provider) => ready.has(provider)),
  };
}

export function getApiKeyNeed(code: string | null | undefined): ApiKeyNeed | null {
  return code && Object.hasOwn(NEED_BY_CODE, code)
    ? NEED_BY_CODE[code as keyof typeof NEED_BY_CODE]
    : null;
}

export function isApiKeyError(error: unknown) {
  return getApiKeyNeed((error as { code?: string } | null)?.code) !== null;
}

export function getApiKeyCopy(need: ApiKeyNeed, details?: Record<string, unknown>) {
  if (need !== "media")
    return {
      title: i18n.t(`common:apiKeys.${need}Title`),
      message: i18n.t(`common:apiKeys.${need}`),
    };
  let message = i18n.t("common:apiKeys.media");
  if (details?.provider === "fal") message = i18n.t("common:apiKeys.fal");
  if (details?.provider === "apimart") message = i18n.t("common:apiKeys.apimart");
  return { title: i18n.t("common:apiKeys.mediaTitle"), message };
}

export function getApiKeyActionKey(need: ApiKeyNeed) {
  return need === "chat" || need === "media" ? "common:apiKeys.add" : "common:apiKeys.check";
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
      action: { label: i18n.t(getApiKeyActionKey(need)), onClick: openApiKeySettings },
    });
  }, 0);
}
