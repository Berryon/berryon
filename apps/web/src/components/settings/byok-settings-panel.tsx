import { CheckCircle, Eye, EyeSlash, Key, Trash } from "@phosphor-icons/react";
import type {
  ByokProviderId,
  ByokProviderStatus,
  ByokSettingsResponse,
  UpdateByokSettingsInput,
} from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";

const ORDERED_PROVIDERS: readonly ByokProviderId[] = [
  "deepseek",
  "anthropic",
  "openai",
  "apimart",
  "fal",
];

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
    modelPlaceholder: "deepseek-chat",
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
    modelPlaceholder: "gpt-4o-mini",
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
): UpdateByokSettingsInput {
  const trimmedKey = values.apiKey.trim();
  const trimmedBaseUrl = values.baseUrl.trim();
  const trimmedModel = values.model.trim();

  switch (provider) {
    case "deepseek":
      return {
        ...(trimmedKey ? { deepseekApiKey: trimmedKey } : {}),
        deepseekBaseUrl: trimmedBaseUrl,
        deepseekModel: trimmedModel,
      };
    case "anthropic":
      return {
        ...(trimmedKey ? { anthropicApiKey: trimmedKey } : {}),
        anthropicBaseUrl: trimmedBaseUrl,
        anthropicModel: trimmedModel,
      };
    case "openai":
      return {
        ...(trimmedKey ? { openaiApiKey: trimmedKey } : {}),
        openaiBaseUrl: trimmedBaseUrl,
        openaiModel: trimmedModel,
      };
    case "apimart":
      return {
        ...(trimmedKey ? { apimartApiKey: trimmedKey } : {}),
        apimartBaseUrl: trimmedBaseUrl,
      };
    case "fal":
      return {
        ...(trimmedKey ? { falApiKey: trimmedKey } : {}),
      };
  }
}

interface ProviderCardProps {
  status: ByokProviderStatus;
  isSaving: boolean;
  isDeleting: boolean;
  onSave: (provider: ByokProviderId, payload: UpdateByokSettingsInput) => Promise<void>;
  onDelete: (provider: ByokProviderId) => Promise<void>;
}

function ByokProviderCard({ status, isSaving, isDeleting, onSave, onDelete }: ProviderCardProps) {
  const { t } = useTranslation("settings");
  const capabilities = PROVIDER_CAPABILITIES[status.provider];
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
    baseUrl.trim() !== (status.baseUrl ?? "") ||
    model.trim() !== (status.model ?? "");

  const handleSave = async () => {
    await onSave(
      status.provider,
      buildProviderUpdatePayload(status.provider, { apiKey, baseUrl, model }),
    );
    setApiKey("");
  };

  const handleDelete = async () => {
    await onDelete(status.provider);
    setApiKey("");
    setBaseUrl("");
    setModel("");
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
          <div className="flex items-center gap-1.5">
            {status.configuredByUser ? (
              <Badge variant="default" className="gap-1 font-normal">
                <CheckCircle className="h-3.5 w-3.5" />
                {status.keyPreview
                  ? t("byok.status.configuredWithHint", { hint: status.keyPreview })
                  : t("byok.status.configured")}
              </Badge>
            ) : status.configuredByServer ? (
              <Badge variant="secondary" className="font-normal">
                {t("byok.status.serverDefault")}
              </Badge>
            ) : (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                {t("byok.status.notConfigured")}
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 p-4 pt-0">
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
                placeholder={
                  status.keyPreview
                    ? t("byok.fields.apiKeyReplacePlaceholder", { hint: status.keyPreview })
                    : t("byok.fields.apiKeyPlaceholder")
                }
                autoComplete="off"
                className="bg-background pr-9"
              />
              <button
                type="button"
                onClick={() => setShowApiKey((prev) => !prev)}
                aria-label={showApiKey ? t("byok.actions.hideKey") : t("byok.actions.showKey")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showApiKey ? <EyeSlash className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        {(capabilities.supportsBaseUrl || capabilities.supportsModel) && (
          <div className="grid gap-3 sm:grid-cols-2">
            {capabilities.supportsBaseUrl && (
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
            disabled={isSaving || isDeleting || !hasPendingChanges}
            onClick={handleSave}
          >
            {isSaving ? t("byok.actions.saving") : t("byok.actions.save")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function ByokSettingsPanel() {
  const { t } = useTranslation("settings");
  const queryClient = useQueryClient();
  const [activeProvider, setActiveProvider] = useState<ByokProviderId | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["byok", "settings"],
    queryFn: async (): Promise<ByokSettingsResponse> => {
      const response = await api.api.byok.$get();
      const json = await response.json();
      if (!json.success) {
        throw new Error(t("byok.messages.loadFailed"));
      }
      return json.data;
    },
  });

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
      toast.error(error instanceof Error ? error.message : t("byok.messages.deleteFailed"));
    },
    onSettled: () => setActiveProvider(null),
  });

  const providerMap = new Map((data?.providers ?? []).map((item) => [item.provider, item]));

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Key className="h-5 w-5" />
            <CardTitle>{t("byok.title")}</CardTitle>
          </div>
          {data && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={data.selfHostMode ? "default" : "secondary"}>
                {data.selfHostMode ? t("byok.modes.selfHost") : t("byok.modes.cloud")}
              </Badge>
              <Badge variant="outline">{t(`byok.storageModes.${data.storageMode}`)}</Badge>
            </div>
          )}
        </div>
        <CardDescription>{t("byok.description")}</CardDescription>
      </section>

      {isLoading ? (
        <div className="space-y-3">
          {ORDERED_PROVIDERS.map((provider) => (
            <div key={provider} className="h-36 animate-pulse rounded-xl bg-muted/60" />
          ))}
        </div>
      ) : isError || !data ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {t("byok.messages.loadFailed")}
        </div>
      ) : (
        <div className="space-y-4">
          {ORDERED_PROVIDERS.map((provider) => {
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
                isSaving={saveMutation.isPending && activeProvider === provider}
                isDeleting={deleteMutation.isPending && activeProvider === provider}
                onSave={async (target, payload) => {
                  await saveMutation.mutateAsync({ provider: target, payload });
                }}
                onDelete={async (target) => {
                  await deleteMutation.mutateAsync(target);
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
