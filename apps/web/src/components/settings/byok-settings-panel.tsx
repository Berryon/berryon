import {
  ArrowSquareOut,
  CheckCircle,
  Eye,
  EyeSlash,
  Trash,
  WarningCircle,
} from "@phosphor-icons/react";
import type {
  ByokProviderId,
  ByokProviderStatus,
  ByokSettingsResponse,
  UpdateByokSettingsInput,
} from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { byokSettingsQuery } from "@/hooks/use-api-key-status";
import { ApiError, api } from "@/lib/api";
import {
  type ApiKeyNeed,
  CHAT_KEY_PROVIDERS,
  getApiKeyReadiness,
  MEDIA_KEY_PROVIDERS,
} from "@/lib/api-keys";

interface ByokDesktopBridge {
  getInfo(): Promise<{ allowLocalByokUrls: boolean }>;
  updateSettings(patch: { allowLocalByokUrls?: boolean }): Promise<{ restartRequired: boolean }>;
}

function getByokDesktopBridge(): ByokDesktopBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as Window & { berryonDesktop?: ByokDesktopBridge }).berryonDesktop;
}

type RequiredKey = Extract<ApiKeyNeed, "chat" | "media">;

const CARD_PROVIDERS: Record<RequiredKey, readonly ByokProviderId[]> = {
  chat: CHAT_KEY_PROVIDERS.filter((provider) => provider !== "deepseek"),
  media: MEDIA_KEY_PROVIDERS,
};

const KEY_LINKS: Record<RequiredKey, readonly { name: string; href: string }[]> = {
  chat: [
    { name: "OpenAI", href: "https://platform.openai.com/api-keys" },
    { name: "DeepSeek", href: "https://platform.deepseek.com/api_keys" },
    { name: "OpenRouter", href: "https://openrouter.ai/settings/keys" },
    { name: "Anthropic", href: "https://console.anthropic.com/settings/keys" },
  ],
  media: [
    { name: "APIMart", href: "https://apimart.ai/keys" },
    { name: "fal", href: "https://fal.ai/dashboard/keys" },
  ],
};

const KEY_NEEDS: readonly RequiredKey[] = ["chat", "media"];

interface ProviderCapabilities {
  supportsBaseUrl: boolean;
  supportsModel: boolean;
  baseUrlPlaceholder?: string;
  modelPlaceholder?: string;
}

const PROVIDER_CAPABILITIES: Record<ByokProviderId, ProviderCapabilities> = {
  deepseek: {
    supportsBaseUrl: true,
    supportsModel: true,
    baseUrlPlaceholder: "https://api.deepseek.com",
    modelPlaceholder: "deepseek-flash",
  },
  anthropic: {
    supportsBaseUrl: true,
    supportsModel: true,
    baseUrlPlaceholder: "https://api.anthropic.com",
    modelPlaceholder: "claude-sonnet-4-6",
  },
  openai: {
    supportsBaseUrl: true,
    supportsModel: true,
    baseUrlPlaceholder: "https://api.openai.com/v1",
    modelPlaceholder: "gpt-4o",
  },
  apimart: {
    supportsBaseUrl: true,
    supportsModel: false,
    baseUrlPlaceholder: "https://api.apimart.ai",
  },
  fal: {
    supportsBaseUrl: false,
    supportsModel: false,
  },
};

function buildProviderUpdatePayload(
  provider: ByokProviderId,
  values: { apiKey: string; baseUrl: string; model: string },
  includeBaseUrl: boolean,
): UpdateByokSettingsInput {
  const trimmedKey = values.apiKey.trim();
  const trimmedBaseUrl = values.baseUrl.trim();
  const trimmedModel = values.model.trim();

  switch (provider) {
    case "deepseek":
      return {
        ...(trimmedKey ? { deepseekApiKey: trimmedKey } : {}),
        ...(includeBaseUrl ? { deepseekBaseUrl: trimmedBaseUrl } : {}),
        deepseekModel: trimmedModel,
      };
    case "anthropic":
      return {
        ...(trimmedKey ? { anthropicApiKey: trimmedKey } : {}),
        ...(includeBaseUrl ? { anthropicBaseUrl: trimmedBaseUrl } : {}),
        anthropicModel: trimmedModel,
      };
    case "openai":
      return {
        ...(trimmedKey ? { openaiApiKey: trimmedKey } : {}),
        ...(includeBaseUrl ? { openaiBaseUrl: trimmedBaseUrl } : {}),
        openaiModel: trimmedModel,
      };
    case "apimart":
      return {
        ...(trimmedKey ? { apimartApiKey: trimmedKey } : {}),
        ...(includeBaseUrl ? { apimartBaseUrl: trimmedBaseUrl } : {}),
      };
    case "fal":
      return {
        ...(trimmedKey ? { falApiKey: trimmedKey } : {}),
      };
  }
}

function StatusBadge({ status }: { status: ByokProviderStatus }) {
  const { t } = useTranslation("settings");

  if (status.decryptFailed) {
    return (
      <Badge variant="destructive" className="gap-1 font-normal">
        <WarningCircle className="h-3.5 w-3.5" />
        {t("byok.status.decryptFailed")}
      </Badge>
    );
  }

  if (status.configuredByUser) {
    const label = status.keyPreview
      ? t("byok.status.configuredWithHint", { hint: status.keyPreview })
      : t("byok.status.configured");
    return (
      <Badge variant="default" className="gap-1 font-normal">
        <CheckCircle className="h-3.5 w-3.5" />
        {label}
      </Badge>
    );
  }

  if (status.configuredByServer) {
    return (
      <Badge variant="secondary" className="font-normal">
        {t("byok.status.serverDefault")}
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="font-normal text-muted-foreground">
      {t("byok.status.notConfigured")}
    </Badge>
  );
}

interface ProviderCardProps {
  status: ByokProviderStatus;
  selfHostMode: boolean;
  isSaving: boolean;
  isDeleting: boolean;
  onSave: (provider: ByokProviderId, payload: UpdateByokSettingsInput) => Promise<void>;
  onDelete: (provider: ByokProviderId) => Promise<void>;
}

function ByokProviderCard({
  status,
  selfHostMode,
  isSaving,
  isDeleting,
  onSave,
  onDelete,
}: ProviderCardProps) {
  const { t } = useTranslation("settings");
  const capabilities = PROVIDER_CAPABILITIES[status.provider];
  const isMediaPipeline = MEDIA_KEY_PROVIDERS.includes(status.provider);
  const isDisabledForCloud = !selfHostMode && isMediaPipeline;
  const showBaseUrlField = capabilities.supportsBaseUrl && selfHostMode;
  const [apiKey, setApiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState(status.baseUrl ?? "");
  const [model, setModel] = useState(status.model ?? "");

  useEffect(() => {
    setBaseUrl(status.baseUrl ?? "");
    setModel(status.model ?? "");
  }, [status.baseUrl, status.model]);

  const hasStoredConfig = Boolean(status.configuredByUser || status.baseUrl || status.model);
  const hasPendingChanges =
    Boolean(apiKey.trim()) ||
    (showBaseUrlField && baseUrl.trim() !== (status.baseUrl ?? "")) ||
    (capabilities.supportsModel && model.trim() !== (status.model ?? ""));

  const keyPlaceholder = status.keyPreview
    ? t("byok.fields.apiKeyReplacePlaceholder", { hint: status.keyPreview })
    : t("byok.fields.apiKeyPlaceholder");

  const handleSave = async () => {
    if (isDisabledForCloud) return;
    try {
      await onSave(
        status.provider,
        buildProviderUpdatePayload(status.provider, { apiKey, baseUrl, model }, showBaseUrlField),
      );
      setApiKey("");
    } catch {
      // Mutation onError / apiFetch handles error feedback
    }
  };

  const handleDelete = async () => {
    try {
      await onDelete(status.provider);
      setApiKey("");
      setBaseUrl("");
      setModel("");
    } catch {
      // Mutation onError / apiFetch handles error feedback
    }
  };

  return (
    <Card className="border-border/70">
      <CardHeader className="p-4 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">
              {t(`byok.providers.${status.provider}.name`)}
            </CardTitle>
            <CardDescription className="mt-1 text-xs">
              {t(`byok.providers.${status.provider}.description`)}
            </CardDescription>
          </div>
          <StatusBadge status={status} />
        </div>
      </CardHeader>

      <CardContent className="space-y-3 p-4 pt-0">
        {status.decryptFailed && (
          <p className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            {t("byok.messages.decryptWarning")}
          </p>
        )}

        {isDisabledForCloud && (
          <p className="rounded-md border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {t("byok.messages.cloudMediaNote")}
          </p>
        )}

        <div className="space-y-1.5">
          <Label htmlFor={`byok-key-${status.provider}`} className="text-xs">
            {t("byok.fields.apiKey")}
          </Label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input
                id={`byok-key-${status.provider}`}
                type={showApiKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={keyPlaceholder}
                disabled={isDisabledForCloud}
                autoComplete="off"
                className="bg-background pr-9"
              />
              <button
                type="button"
                disabled={isDisabledForCloud}
                onClick={() => setShowApiKey((prev) => !prev)}
                aria-label={showApiKey ? t("byok.actions.hideKey") : t("byok.actions.showKey")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
              >
                {showApiKey ? <EyeSlash className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        {(showBaseUrlField || capabilities.supportsModel) && (
          <div className="grid gap-3 sm:grid-cols-2">
            {showBaseUrlField && (
              <div className="space-y-1.5">
                <Label htmlFor={`byok-url-${status.provider}`} className="text-xs">
                  {t("byok.fields.baseUrl")}
                </Label>
                <Input
                  id={`byok-url-${status.provider}`}
                  type="url"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder={capabilities.baseUrlPlaceholder}
                  disabled={isDisabledForCloud}
                  className="bg-background"
                />
              </div>
            )}

            {capabilities.supportsModel && (
              <div className="space-y-1.5">
                <Label htmlFor={`byok-model-${status.provider}`} className="text-xs">
                  {t("byok.fields.model")}
                </Label>
                <Input
                  id={`byok-model-${status.provider}`}
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={capabilities.modelPlaceholder}
                  className="bg-background"
                />
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          {hasStoredConfig && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isDeleting || isSaving}
              onClick={handleDelete}
              className="text-destructive hover:text-destructive"
            >
              <Trash className="mr-1.5 h-3.5 w-3.5" />
              {isDeleting ? t("byok.actions.removing") : t("byok.actions.remove")}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={isDisabledForCloud || isSaving || isDeleting || !hasPendingChanges}
            onClick={handleSave}
          >
            {isSaving ? t("byok.actions.saving") : t("byok.actions.save")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

interface ByokProviderListProps {
  data: ByokSettingsResponse | undefined;
  isLoading: boolean;
  isError: boolean;
  activeProvider: ByokProviderId | null;
  isSaving: boolean;
  isDeleting: boolean;
  onSave: (provider: ByokProviderId, payload: UpdateByokSettingsInput) => Promise<void>;
  onDelete: (provider: ByokProviderId) => Promise<void>;
  chatFooter: ReactNode;
}

function KeyRequirements({ providers }: { providers: readonly ByokProviderStatus[] }) {
  const { t } = useTranslation("settings");
  const readiness = getApiKeyReadiness(providers);

  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {KEY_NEEDS.map((need) => (
        <li key={need} data-key-requirement={need} data-ready={readiness[need]} className="p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">{t(`byok.requirements.${need}.title`)}</p>
            <Badge
              variant={readiness[need] ? "default" : "outline"}
              className="shrink-0 gap-1 font-normal"
            >
              {readiness[need] ? (
                <CheckCircle className="h-3.5 w-3.5" />
              ) : (
                <WarningCircle className="h-3.5 w-3.5 text-destructive" />
              )}
              {readiness[need] ? t("byok.status.configured") : t("byok.status.missing")}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t(`byok.requirements.${need}.providers`)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="text-muted-foreground">{t("byok.getKey")}</span>
            {KEY_LINKS[need].map((link) => (
              <a
                key={link.name}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-foreground underline underline-offset-2 hover:opacity-80"
              >
                {link.name}
                <ArrowSquareOut className="h-3 w-3" aria-hidden />
              </a>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

function ByokProviderList({
  data,
  isLoading,
  isError,
  activeProvider,
  isSaving,
  isDeleting,
  onSave,
  onDelete,
  chatFooter,
}: ByokProviderListProps) {
  const { t } = useTranslation("settings");

  if (isLoading) {
    return (
      <div className="space-y-3">
        {KEY_NEEDS.flatMap((need) => CARD_PROVIDERS[need]).map((provider) => (
          <div key={provider} className="h-36 animate-pulse rounded-xl bg-muted/60" />
        ))}
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
        {t("byok.messages.loadFailed")}
      </div>
    );
  }

  const providerMap = new Map(data.providers.map((item) => [item.provider, item]));

  return (
    <div className="space-y-6">
      <KeyRequirements providers={data.providers} />
      {KEY_NEEDS.map((need) => (
        <section key={need} className="space-y-3">
          <h4 className="text-sm font-semibold">{t(`byok.requirements.${need}.title`)}</h4>
          {CARD_PROVIDERS[need].map((provider) => {
            const status = providerMap.get(provider) ?? {
              provider,
              configuredByUser: false,
              configuredByServer: false,
              keyPreview: null,
              baseUrl: null,
              model: null,
            };
            return (
              <ByokProviderCard
                key={provider}
                status={status}
                selfHostMode={data.selfHostMode}
                isSaving={isSaving && activeProvider === provider}
                isDeleting={isDeleting && activeProvider === provider}
                onSave={onSave}
                onDelete={onDelete}
              />
            );
          })}
          {need === "chat" ? chatFooter : null}
        </section>
      ))}
    </div>
  );
}

export function ByokSettingsPanel() {
  const { t } = useTranslation("settings");
  const queryClient = useQueryClient();
  const [activeProvider, setActiveProvider] = useState<ByokProviderId | null>(null);
  const [allowLocalByok, setAllowLocalByok] = useState<boolean | null>(null);
  const [savingLocalToggle, setSavingLocalToggle] = useState(false);

  useEffect(() => {
    const bridge = getByokDesktopBridge();
    if (!bridge) return;
    let active = true;
    void bridge
      .getInfo()
      .then((info) => {
        if (active) setAllowLocalByok(info.allowLocalByokUrls);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const handleToggleLocalByok = async (checked: boolean) => {
    const bridge = getByokDesktopBridge();
    if (!bridge) return;
    setSavingLocalToggle(true);
    try {
      await bridge.updateSettings({ allowLocalByokUrls: checked });
      setAllowLocalByok(checked);
      toast.success(t(checked ? "desktop.localByokEnabled" : "desktop.localByokDisabled"));
      void queryClient.invalidateQueries({ queryKey: ["byok", "settings"] });
    } catch {
      toast.error(t("desktop.updateFailed"));
    } finally {
      setSavingLocalToggle(false);
    }
  };

  const { data, isLoading, isError } = useQuery(byokSettingsQuery);

  const saveMutation = useMutation({
    mutationFn: async ({
      provider,
      payload,
    }: {
      provider: ByokProviderId;
      payload: UpdateByokSettingsInput;
    }) => {
      setActiveProvider(provider);
      const response = await api.api.byok.$put({ json: payload });
      const json = await response.json();
      if (!json.success) {
        throw new Error(t("byok.messages.saveFailed"));
      }
      return json.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["byok", "settings"], updated);
      toast.success(t("byok.messages.saveSuccess"));
    },
    onError: (error) => {
      if (error instanceof ApiError) return;
      toast.error(error instanceof Error ? error.message : t("byok.messages.saveFailed"));
    },
    onSettled: () => setActiveProvider(null),
  });

  const deleteMutation = useMutation({
    mutationFn: async (provider: ByokProviderId) => {
      setActiveProvider(provider);
      const response = await api.api.byok[":provider"].$delete({ param: { provider } });
      const json = await response.json();
      if (!json.success) {
        throw new Error(t("byok.messages.deleteFailed"));
      }
      return json.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["byok", "settings"], updated);
      toast.success(t("byok.messages.deleteSuccess"));
    },
    onError: (error) => {
      if (error instanceof ApiError) return;
      toast.error(error instanceof Error ? error.message : t("byok.messages.deleteFailed"));
    },
    onSettled: () => setActiveProvider(null),
  });

  const localModelToggle =
    allowLocalByok !== null ? (
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card px-4 py-3">
        <div className="space-y-0.5">
          <Label htmlFor="byok-desktop-allow-local" className="text-sm font-medium">
            {t("desktop.localByokTitle")}
          </Label>
          <p className="text-xs text-muted-foreground">{t("desktop.localByokDescription")}</p>
        </div>
        <Switch
          id="byok-desktop-allow-local"
          checked={allowLocalByok}
          disabled={savingLocalToggle}
          onCheckedChange={(checked) => void handleToggleLocalByok(checked)}
        />
      </div>
    ) : null;

  return (
    <div className="space-y-4">
      <p className="text-sm text-foreground">{t("byok.lead")}</p>

      <ByokProviderList
        data={data}
        isLoading={isLoading}
        isError={isError}
        activeProvider={activeProvider}
        isSaving={saveMutation.isPending}
        isDeleting={deleteMutation.isPending}
        onSave={async (target, payload) => {
          await saveMutation.mutateAsync({ provider: target, payload });
        }}
        onDelete={async (target) => {
          await deleteMutation.mutateAsync(target);
        }}
        chatFooter={localModelToggle}
      />

      <div className="space-y-2 text-xs text-muted-foreground">
        <p>{t("byok.description")}</p>
        {data?.selfHostMode && <p>{t("byok.providerBilling")}</p>}
        {data && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-normal text-muted-foreground">
              {data.selfHostMode ? t("byok.modes.selfHost") : t("byok.modes.cloud")}
            </Badge>
            {data.selfHostMode && (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                {t(`byok.storageModes.${data.storageMode}`)}
              </Badge>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
