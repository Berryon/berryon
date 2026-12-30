import {
  type ByokProviderId,
  type ByokProviderStatus,
  ERROR_CODES,
  isPaywallError,
} from "@repo/shared";
import { toast } from "sonner";
import { i18n } from "@/i18n";
import {
  isAiSourceUnchosen,
  isDesktopCloud,
  runDesktopAccount,
  useDesktopAccountStore,
} from "./desktop-account";

const NEED_BY_CODE = {
  [ERROR_CODES.LLM_KEY_REQUIRED]: "chat",
  [ERROR_CODES.MEDIA_KEY_REQUIRED]: "media",
  [ERROR_CODES.LLM_KEY_REJECTED]: "chatRejected",
  [ERROR_CODES.MEDIA_KEY_REJECTED]: "mediaRejected",
  [ERROR_CODES.LLM_BALANCE_EMPTY]: "chatBalance",
  [ERROR_CODES.MEDIA_BALANCE_EMPTY]: "mediaBalance",
} as const;

const DESKTOP_NEED_BY_CODE = {
  AI_SOURCE_REQUIRED: "source",
  CLOUD_BALANCE_EMPTY: "cloudBalance",
  CLOUD_SIGN_IN_REQUIRED: "cloudSignIn",
  CLOUD_UNREACHABLE: "cloudUnreachable",
  CLOUD_UPLOAD_FAILED: "cloudUpload",
  CLOUD_FEATURE_UNAVAILABLE: "cloudFeature",
} as const;

export type DesktopAiNeed = (typeof DESKTOP_NEED_BY_CODE)[keyof typeof DESKTOP_NEED_BY_CODE];
export type ApiKeyNeed = (typeof NEED_BY_CODE)[keyof typeof NEED_BY_CODE] | DesktopAiNeed;

export type AiStep =
  | "addKey"
  | "checkKeys"
  | "useCloud"
  | "addKeys"
  | "topUp"
  | "signIn"
  | "openSettings";

const STEPS_BY_NEED: Record<ApiKeyNeed, readonly AiStep[]> = {
  chat: ["addKey"],
  media: ["addKey"],
  chatRejected: ["checkKeys"],
  mediaRejected: ["checkKeys"],
  chatBalance: ["checkKeys"],
  mediaBalance: ["checkKeys"],
  source: ["useCloud", "addKeys"],
  cloudBalance: ["topUp"],
  cloudSignIn: ["signIn"],
  cloudUnreachable: [],
  cloudUpload: [],
  cloudFeature: ["openSettings"],
};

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

export function getDesktopAiNeed(code: string | null | undefined): DesktopAiNeed | null {
  if (code && Object.hasOwn(DESKTOP_NEED_BY_CODE, code))
    return DESKTOP_NEED_BY_CODE[code as keyof typeof DESKTOP_NEED_BY_CODE];
  return isPaywallError(code ?? undefined) && isDesktopCloud() ? "cloudBalance" : null;
}

export function getApiKeyNeed(code: string | null | undefined): ApiKeyNeed | null {
  return code && Object.hasOwn(NEED_BY_CODE, code)
    ? NEED_BY_CODE[code as keyof typeof NEED_BY_CODE]
    : getDesktopAiNeed(code);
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

export function getAiSteps(need: ApiKeyNeed) {
  return STEPS_BY_NEED[need];
}

export function getAiStepLabelKey(step: AiStep) {
  if (step === "addKey") return "common:apiKeys.add";
  return step === "checkKeys" ? "common:apiKeys.check" : (`common:aiSteps.${step}` as const);
}

let openSettings: (() => void) | null = null;
let openWhenReady = false;

export function registerApiKeySettings(open: () => void) {
  openSettings = open;
  if (openWhenReady) {
    openWhenReady = false;
    open();
  }
  return () => {
    if (openSettings === open) openSettings = null;
  };
}

export function openApiKeySettings() {
  openSettings?.();
}

export function openApiKeySettingsWhenReady() {
  if (openSettings) openSettings();
  else openWhenReady = true;
}

const isSignedIn = () => useDesktopAccountStore.getState().account?.status === "signed_in";

async function switchToCloud() {
  if (!isSignedIn()) {
    const finished = await signInFromStep();
    if (!finished || !isSignedIn()) return finished;
  }
  const switched = await runDesktopAccount((bridge) => bridge.setAiSource("cloud"));
  if (switched) toast.success(i18n.t("common:aiSteps.cloudOn"));
  return switched;
}

function signInFromStep() {
  openApiKeySettings();
  return runDesktopAccount((bridge) => bridge.signIn());
}

async function switchToOwnKeys() {
  const switched = await runDesktopAccount((bridge) => bridge.setAiSource("byok"));
  if (switched) openApiKeySettings();
  return switched;
}

export async function runAiStep(step: AiStep) {
  let done = true;
  if (step === "useCloud") done = await switchToCloud();
  else if (step === "addKeys") done = await switchToOwnKeys();
  else if (step === "topUp") done = await runDesktopAccount((bridge) => bridge.openTopUp());
  else if (step === "signIn") done = await signInFromStep();
  else openApiKeySettings();
  if (!done) toast.error(i18n.t("common:aiSteps.failed"));
}

let keyToast: string | number | undefined;

export function showApiKeyToast(need: ApiKeyNeed, details?: Record<string, unknown>) {
  const { title, message } = getApiKeyCopy(need, details);
  const [step, other] = getAiSteps(need);
  const button = (action: AiStep) => ({
    label: i18n.t(getAiStepLabelKey(action)),
    onClick: () => void runAiStep(action),
  });
  setTimeout(() => {
    for (const item of toast.getToasts()) {
      if (item.id === keyToast || ("title" in item && item.title === message))
        toast.dismiss(item.id);
    }
    keyToast = toast.warning(title, {
      description: message,
      duration: 12_000,
      ...(step && { action: button(step) }),
      ...(other && {
        cancel: button(other),
        className: "flex-wrap [&_[data-content]]:flex-[1_0_85%]! [&_[data-action]]:ml-0!",
      }),
    });
  }, 0);
}

export function explainAiNeed(error: unknown): DesktopAiNeed | null {
  const { code, details } = (error ?? {}) as { code?: string; details?: Record<string, unknown> };
  const need = getDesktopAiNeed(code);
  if (need) showApiKeyToast(need, details);
  return need;
}

export function offerAiSource(): boolean {
  if (!isAiSourceUnchosen()) return false;
  showApiKeyToast("source");
  return true;
}
