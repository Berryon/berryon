import {
  CaretDownIcon,
  CheckIcon,
  ImageIcon,
  LockSimpleIcon,
  SparkleIcon,
  VideoCameraIcon,
} from "@phosphor-icons/react";
import {
  canUseModelWithPlan,
  type ImageModelConfig,
  type PlanTier,
  type VideoModelConfig,
} from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { getModelDescriptionKey } from "@/lib/model-display";
import { getModelIcon } from "@/lib/model-icons";
import { cn } from "@/lib/utils";
import { IMAGE_MODELS, VIDEO_MODELS } from "@/stores/ai-store-constants";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { openSubscriptionDialog } from "@/stores/use-subscription-store";

type ModelConfig = ImageModelConfig | VideoModelConfig;

export function ChatModelPreferences() {
  const projectId = useAIStore((state) => state.projectId);
  const chatAutoModel = useAgentStore((state) => state.chatAutoModel);
  const chatMediaMode = useAgentStore((state) => state.chatMediaMode);
  const chatImageModels = useAgentStore((state) => state.chatImageModels);
  const chatVideoModels = useAgentStore((state) => state.chatVideoModels);
  const setChatAutoModel = useAgentStore((state) => state.setChatAutoModel);
  const setChatMediaMode = useAgentStore((state) => state.setChatMediaMode);
  const setChatImageModelEnabled = useAgentStore((state) => state.setChatImageModelEnabled);
  const setChatVideoModelEnabled = useAgentStore((state) => state.setChatVideoModelEnabled);
  const { t } = useTranslation("canvas");
  const { data: userData } = useQuery({
    queryKey: ["user", "me"],
    queryFn: async () => {
      const response = await api.api.user.me.$get();
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || "Failed to fetch user data");
      return json.data;
    },
  });
  const planTier = (userData?.plan?.effectiveTier ?? "free") as PlanTier;
  const selectedCount = chatImageModels.length + chatVideoModels.length;
  const triggerLabel = chatAutoModel
    ? t("chat.autoModel")
    : t("chat.modelPreferenceCount", { count: selectedCount });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-8 max-w-[132px] items-center gap-1.5 rounded-full bg-muted/70 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
          aria-label={t("chat.modelPreferences")}
        >
          <SparkleIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{triggerLabel}</span>
          <CaretDownIcon className="h-3 w-3 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="top"
        sideOffset={8}
        collisionPadding={16}
        className="z-300 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-[18px] border-border/80 bg-popover/95 p-0 shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-border/70 px-4 py-3.5">
          <div>
            <p className="text-sm font-semibold text-foreground">{t("chat.modelPreferences")}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {t("chat.modelPreferencesDescription")}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-xs font-medium text-foreground">
            <span>{t("chat.autoModel")}</span>
            <Switch
              checked={chatAutoModel}
              onCheckedChange={(auto) => setChatAutoModel(auto, projectId)}
              aria-label={t("chat.autoModel")}
            />
          </div>
        </div>

        <Tabs
          value={chatMediaMode}
          onValueChange={(value) => setChatMediaMode(value as "image" | "video", projectId)}
        >
          <div className="px-3 pt-3">
            <TabsList className="grid h-9 w-full grid-cols-2 rounded-[10px] p-1">
              <TabsTrigger value="image" className="h-7 gap-1.5 rounded-[7px] py-1 text-xs">
                <ImageIcon className="h-3.5 w-3.5" />
                {t("mediaMode.image")}
              </TabsTrigger>
              <TabsTrigger value="video" className="h-7 gap-1.5 rounded-[7px] py-1 text-xs">
                <VideoCameraIcon className="h-3.5 w-3.5" />
                {t("mediaMode.video")}
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="image" className="mt-0 max-h-[360px] overflow-y-auto p-2">
            {IMAGE_MODELS.map((model) => (
              <ModelPreferenceRow
                key={model.id}
                model={model}
                checked={chatAutoModel || chatImageModels.some((item) => item.id === model.id)}
                disabled={chatAutoModel}
                isLastChecked={chatImageModels.length <= 1}
                planTier={planTier}
                onCheckedChange={(checked) => setChatImageModelEnabled(model, checked, projectId)}
              />
            ))}
          </TabsContent>
          <TabsContent value="video" className="mt-0 max-h-[360px] overflow-y-auto p-2">
            {VIDEO_MODELS.map((model) => (
              <ModelPreferenceRow
                key={model.id}
                model={model}
                checked={chatAutoModel || chatVideoModels.some((item) => item.id === model.id)}
                disabled={chatAutoModel}
                isLastChecked={chatVideoModels.length <= 1}
                planTier={planTier}
                onCheckedChange={(checked) => setChatVideoModelEnabled(model, checked, projectId)}
              />
            ))}
          </TabsContent>
        </Tabs>
      </PopoverContent>
    </Popover>
  );
}

function ModelPreferenceRow({
  model,
  checked,
  disabled,
  isLastChecked,
  planTier,
  onCheckedChange,
}: {
  model: ModelConfig;
  checked: boolean;
  disabled: boolean;
  isLastChecked: boolean;
  planTier: PlanTier;
  onCheckedChange: (checked: boolean) => void;
}) {
  const { t } = useTranslation("canvas");
  const locked = !canUseModelWithPlan(planTier, model.id);
  const descriptionKey = getModelDescriptionKey(model);
  const Icon = getModelIcon(model.id, model.provider).Color;
  const content = (
    <>
      <Icon size={18} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium text-foreground">{model.name}</span>
        {descriptionKey ? (
          <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
            {t(descriptionKey)}
          </span>
        ) : null}
      </span>
    </>
  );

  if (locked) {
    return (
      <button
        type="button"
        onClick={() => openSubscriptionDialog()}
        className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left opacity-70 transition-colors hover:bg-accent/70"
      >
        {content}
        <LockSimpleIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </button>
    );
  }

  // With Auto on every model is available, so rows are read-only. With Auto off,
  // the last checked model in a tab cannot be unchecked.
  const blocked = disabled || (checked && isLastChecked);
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={model.name}
      aria-disabled={blocked}
      onClick={() => {
        if (blocked) return;
        onCheckedChange(!checked);
      }}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left transition-colors",
        disabled ? "cursor-default" : "hover:bg-accent/70",
        !disabled && blocked && "cursor-not-allowed",
      )}
    >
      {content}
      <span
        aria-hidden
        className={cn(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border",
          checked ? "border-border bg-muted text-muted-foreground" : "border-border/70",
          checked && !disabled && "text-foreground",
        )}
      >
        {checked ? <CheckIcon className="h-3 w-3" weight="bold" /> : null}
      </span>
    </button>
  );
}
