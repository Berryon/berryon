import {
  ArrowLeftIcon,
  CheckIcon,
  FloppyDiskIcon,
  LightningIcon,
  ShareNetworkIcon,
  SpinnerGapIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { BrandBrief } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import {
  type ComponentProps,
  type CSSProperties,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { preloadGenerationTurnstile } from "@/components/auth/turnstile-widget";
import { OwnerReviewControls } from "@/components/review/owner-review-controls";
import { openSettingsModal } from "@/components/settings/settings-context";
import { Button } from "@/components/ui/button";
import { env } from "@/env";
import { formatCount } from "@/i18n/format";
import { api } from "@/lib/api";
import type { BrandBindingStatus } from "@/lib/brand-brief";
import { isComposingKey } from "@/lib/ime-keyboard";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { AGENT_PANEL_TOP_BAR_GAP, useAgentStore } from "@/stores/use-agent-store";
import { BrandKitPill } from "./brand-kit-pill";
import { PublishModal } from "./publish-modal";

type SaveStatus = "idle" | "saving" | "saved" | "error";

interface CanvasTopBarProps {
  projectId: string;
  projectName: string;
  onRename?: (newName: string) => void;
  onSave?: () => void;
  isSaving: boolean;
  saveStatus: SaveStatus;
  brandBrief?: (BrandBrief & { status: "ready" }) | null;
  brandBindingStatus: BrandBindingStatus;
}

function SurfaceButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      variant="outline"
      size="sm"
      className={cn(
        "h-10 shrink-0 rounded-full border-border/80 bg-popover/75 backdrop-blur-md px-4 text-foreground hover:bg-accent/85 hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function SaveStateChip({
  isSaving,
  saveStatus,
  onSave,
}: Pick<CanvasTopBarProps, "isSaving" | "saveStatus" | "onSave">) {
  const { t } = useTranslation("canvas");
  const isBusy = isSaving || saveStatus === "saving";
  const isError = saveStatus === "error";
  let label = t("topBar.manualSave");
  let Icon = FloppyDiskIcon;
  let stateClass = "text-muted-foreground hover:bg-accent/85 hover:text-foreground";
  if (isError) {
    label = t("topBar.retrySave");
    Icon = WarningCircleIcon;
    stateClass = "text-destructive hover:bg-destructive/10";
  } else if (saveStatus === "saved") {
    label = t("topBar.saved");
    Icon = CheckIcon;
    stateClass =
      "bg-emerald-500/12 text-emerald-600 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.18)] hover:bg-emerald-500/16 dark:text-emerald-400";
  }
  if (isBusy) {
    label = t("topBar.saving");
    Icon = SpinnerGapIcon;
    stateClass = "cursor-wait text-foreground/80";
  }

  return (
    <button
      type="button"
      onClick={onSave}
      disabled={isBusy}
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center gap-2 rounded-full border border-border/80 bg-popover/75 backdrop-blur-md px-0 text-[11px] font-medium shadow-[inset_0_1px_0_hsl(var(--background)/0.9)] transition-colors md:w-auto md:px-3",
        isError && "w-auto px-2",
        stateClass,
      )}
      aria-live="polite"
      aria-label={label}
      title={t(isError ? "page.saveFailed" : "topBar.saveProject")}
    >
      <Icon aria-hidden="true" className={cn("h-3.5 w-3.5 shrink-0", isBusy && "animate-spin")} />
      <span className={cn("whitespace-nowrap", !isError && "sr-only md:not-sr-only")}>{label}</span>
    </button>
  );
}

function EditableProjectName({
  name,
  onRename,
}: {
  name: string;
  onRename?: (newName: string) => void;
}) {
  const { t } = useTranslation("canvas");
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync editValue when name prop changes (e.g., after save)
  useEffect(() => {
    if (!isEditing) {
      setEditValue(name);
    }
  }, [name, isEditing]);

  // Focus input when entering edit mode
  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleSubmit = useCallback(() => {
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== name) {
      onRename?.(trimmed);
    } else {
      // Reset to original if empty or unchanged
      setEditValue(name);
    }
    setIsEditing(false);
  }, [editValue, name, onRename]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (isComposingKey(e.nativeEvent)) return;
      if (e.key === "Enter") {
        e.preventDefault();
        handleSubmit();
      } else if (e.key === "Escape") {
        setEditValue(name);
        setIsEditing(false);
      }
    },
    [handleSubmit, name],
  );

  if (isEditing) {
    return (
      <input
        ref={inputRef}
        type="text"
        value={editValue}
        onChange={(e) => setEditValue(e.target.value)}
        onBlur={handleSubmit}
        onKeyDown={handleKeyDown}
        className="h-8 w-full max-w-32 min-w-0 flex-1 bg-background/0 px-2 md:px-4 text-sm font-medium text-foreground outline-hidden selection:bg-primary/30 selection:text-foreground"
        maxLength={50}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setIsEditing(true)}
      className="block min-w-0 flex-1 truncate whitespace-nowrap px-2 md:px-4 py-2 text-sm font-medium text-foreground transition-colors hover:text-foreground/80"
      title={t("topBar.clickToRename")}
    >
      {name}
    </button>
  );
}

function CreditsBadge() {
  const { t, i18n } = useTranslation("canvas");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

  const { data: userData } = useQuery({
    queryKey: ["user", "me"],
    queryFn: async () => {
      const response = await api.api.user.me.$get();
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message);
      return json.data;
    },
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
  });

  useEffect(() => {
    if (!userData?.isAdmin || !env.VITE_TURNSTILE_SITE_KEY) return;
    void preloadGenerationTurnstile().catch(() => undefined);
  }, [userData?.isAdmin]);

  return (
    <SurfaceButton
      onClick={() => openSettingsModal("billing")}
      className="w-10 justify-center px-3 xl:w-28"
      title={t("topBar.openBilling")}
    >
      <LightningIcon className="h-4 w-4 text-primary xl:mr-1.5" weight="fill" />
      <span className="hidden tabular-nums xl:inline">
        {userData?.credits == null ? "..." : formatCount(userData.credits, language)}
      </span>
    </SurfaceButton>
  );
}

export function CanvasTopBar({
  projectId,
  projectName,
  onRename,
  onSave,
  isSaving,
  saveStatus,
  brandBrief = null,
  brandBindingStatus,
}: CanvasTopBarProps) {
  const { t } = useTranslation("canvas");
  const [isPublishOpen, setIsPublishOpen] = useState(false);
  const isAgentPanelOpen = useAgentStore((s) => s.isOpen);
  const agentPanelWidth = useAgentStore((s) => s.agentPanelWidth);
  const topBarStyle = isAgentPanelOpen
    ? ({
        "--agent-panel-offset": `${agentPanelWidth + AGENT_PANEL_TOP_BAR_GAP}px`,
      } as CSSProperties)
    : undefined;

  return (
    <>
      <div
        data-canvas-top-bar
        className={cn(
          "pointer-events-none fixed top-3 left-3 sm:top-6 sm:left-6 z-300 transition-[right] duration-200 ease-out",
          isAgentPanelOpen && "max-md:hidden",
          isAgentPanelOpen
            ? "right-3 sm:right-6 md:right-(--agent-panel-offset)"
            : "right-3 sm:right-6",
        )}
        style={topBarStyle}
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 lg:gap-4">
          <div className="pointer-events-auto flex min-w-0 flex-1 basis-[320px] xl:basis-[640px] items-center gap-2">
            <SurfaceButton asChild className="px-3 xl:pl-3.5 xl:pr-4">
              <Link to={ROUTES.PROJECTS} aria-label={t("page.backToProjects")}>
                <ArrowLeftIcon className="h-4 w-4 xl:mr-1.5" />
                <span className="hidden xl:inline">{t("page.backToProjects")}</span>
              </Link>
            </SurfaceButton>
            <div className="flex max-w-[300px] min-w-0 flex-1 items-center gap-1 md:gap-2 overflow-hidden rounded-full border border-border/80 bg-popover/75 pr-1 backdrop-blur-md transition-[border-color,box-shadow] focus-within:border-ring/80 focus-within:ring-1 focus-within:ring-ring/30">
              <EditableProjectName name={projectName} onRename={onRename} />
              <SaveStateChip isSaving={isSaving} saveStatus={saveStatus} onSave={onSave} />
            </div>
            <BrandKitPill
              projectId={projectId}
              brandBrief={brandBrief}
              brandBindingStatus={brandBindingStatus}
            />
          </div>
          <div className="pointer-events-auto ml-auto flex shrink-0 items-center gap-2">
            <OwnerReviewControls projectId={projectId} />
            <SurfaceButton
              className="w-10 justify-center px-3 xl:w-28"
              onClick={() => setIsPublishOpen(true)}
              aria-label={t("publish.button")}
            >
              <ShareNetworkIcon className="h-4 w-4 xl:mr-1.5" />
              <span className="hidden xl:inline">{t("publish.button")}</span>
            </SurfaceButton>
            <CreditsBadge />
          </div>
        </div>
      </div>
      <PublishModal projectId={projectId} open={isPublishOpen} onOpenChange={setIsPublishOpen} />
    </>
  );
}
