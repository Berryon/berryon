import {
  ArrowLeftIcon,
  CaretDownIcon,
  CheckIcon,
  FloppyDiskIcon,
  GearSixIcon,
  LightningIcon,
  PencilSimpleIcon,
  SpinnerGapIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { preloadGenerationTurnstile } from "@/components/auth/turnstile-widget";
import { OwnerReviewControls } from "@/components/review/owner-review-controls";
import { openSettingsModal } from "@/components/settings/settings-context";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { env } from "@/env";
import { formatCount } from "@/i18n/format";
import { api } from "@/lib/api";
import { isComposingKey } from "@/lib/ime-keyboard";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { AGENT_PANEL_TOP_BAR_GAP, useAgentStore } from "@/stores/use-agent-store";
import { PublishModal } from "./publish-modal";

type SaveStatus = "idle" | "saving" | "saved" | "error";

/** Below this balance the credits readout turns into a top-up prompt. */
const LOW_CREDIT_THRESHOLD = 50;

interface CanvasTopBarProps {
  projectId: string;
  projectName: string;
  onRename?: (newName: string) => void;
  onSave?: () => void;
  isSaving: boolean;
  saveStatus: SaveStatus;
}

const SAVE_SHORTCUT =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘S" : "Ctrl+S";

function SaveStatusText({
  isSaving,
  saveStatus,
  onSave,
}: Pick<CanvasTopBarProps, "isSaving" | "saveStatus" | "onSave">) {
  const { t } = useTranslation("canvas");
  if (saveStatus === "error" && !isSaving) {
    return (
      <button
        type="button"
        onClick={onSave}
        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium text-destructive transition-colors hover:bg-destructive/10"
        title={t("page.saveFailed")}
      >
        <WarningCircleIcon aria-hidden="true" className="h-3.5 w-3.5" />
        {t("topBar.retrySave")}
      </button>
    );
  }
  const isBusy = isSaving || saveStatus === "saving";
  if (!isBusy && saveStatus !== "saved") return null;
  const Icon = isBusy ? SpinnerGapIcon : CheckIcon;
  return (
    <span
      aria-live="polite"
      className="hidden shrink-0 items-center gap-1 pr-1 text-[11px] text-muted-foreground sm:inline-flex"
    >
      <Icon aria-hidden="true" className={cn("h-3 w-3", isBusy && "animate-spin")} />
      {t(isBusy ? "topBar.saving" : "topBar.saved")}
    </span>
  );
}

function ProjectNameInput({
  name,
  onRename,
  onDone,
}: {
  name: string;
  onRename?: (newName: string) => void;
  onDone: () => void;
}) {
  const [value, setValue] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const submit = useCallback(() => {
    const trimmed = value.trim();
    if (trimmed && trimmed !== name) onRename?.(trimmed);
    onDone();
  }, [name, onDone, onRename, value]);

  return (
    <input
      ref={inputRef}
      type="text"
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onBlur={submit}
      onKeyDown={(event) => {
        if (isComposingKey(event.nativeEvent)) return;
        if (event.key === "Enter") {
          event.preventDefault();
          submit();
        } else if (event.key === "Escape") {
          onDone();
        }
      }}
      className="h-8 w-40 min-w-0 rounded-full bg-background/0 px-2.5 text-sm font-medium text-foreground outline-hidden selection:bg-primary/30 selection:text-foreground"
      maxLength={50}
    />
  );
}

function useCurrentUser() {
  return useQuery({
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
}

function CreditsReadout({ credits }: { credits: number | null | undefined }) {
  const { t, i18n } = useTranslation("canvas");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const isLow = credits != null && credits < LOW_CREDIT_THRESHOLD;
  return (
    <button
      type="button"
      onClick={() => openSettingsModal("billing")}
      title={t(isLow ? "topBar.buyCredits" : "topBar.openBilling")}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs tabular-nums transition-colors hover:bg-accent/85",
        isLow ? "font-semibold text-primary" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <LightningIcon aria-hidden="true" className="h-3.5 w-3.5 text-primary" weight="fill" />
      {credits == null ? "…" : formatCount(credits, language)}
    </button>
  );
}

function ProjectMenu({
  projectName,
  onRename,
  onSave,
  isSaving,
  saveStatus,
}: Omit<CanvasTopBarProps, "projectId">) {
  const { t, i18n } = useTranslation("canvas");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const [isRenaming, setIsRenaming] = useState(false);
  const renameRequestedRef = useRef(false);
  const { data: user } = useCurrentUser();
  const credits = user?.credits;

  useEffect(() => {
    if (!user?.isAdmin || !env.VITE_TURNSTILE_SITE_KEY) return;
    void preloadGenerationTurnstile().catch(() => undefined);
  }, [user?.isAdmin]);

  return (
    <div className="flex h-10 min-w-0 items-center gap-0.5 rounded-full border border-border/80 bg-popover/75 px-1 backdrop-blur-md">
      <Link
        to={ROUTES.PROJECTS}
        aria-label={t("page.backToProjects")}
        title={t("page.backToProjects")}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
      >
        <ArrowLeftIcon className="h-4 w-4" />
      </Link>
      <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
      {isRenaming ? (
        <ProjectNameInput
          name={projectName}
          onRename={onRename}
          onDone={() => setIsRenaming(false)}
        />
      ) : (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={t("topBar.projectMenu")}
              onDoubleClick={() => setIsRenaming(true)}
              className="flex h-8 min-w-0 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent/85 data-[state=open]:bg-accent/85"
            >
              <span className="max-w-[28vw] truncate md:max-w-[240px]">{projectName}</span>
              <CaretDownIcon
                aria-hidden="true"
                className="h-3 w-3 shrink-0 text-muted-foreground"
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            sideOffset={8}
            className="z-320 w-60"
            onCloseAutoFocus={(event) => {
              if (!renameRequestedRef.current) return;
              renameRequestedRef.current = false;
              event.preventDefault();
              setIsRenaming(true);
            }}
          >
            <DropdownMenuItem onSelect={() => (renameRequestedRef.current = true)}>
              <PencilSimpleIcon />
              {t("topBar.rename")}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={isSaving} onSelect={() => onSave?.()}>
              <FloppyDiskIcon />
              {t("topBar.saveNow")}
              <DropdownMenuShortcut>{SAVE_SHORTCUT}</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => openSettingsModal("billing")}>
              <LightningIcon weight="fill" className="text-primary" />
              <span className="flex-1">{t("topBar.credits")}</span>
              <span className="tabular-nums text-muted-foreground">
                {credits == null ? "…" : formatCount(credits, language)}
              </span>
              <span className="text-xs font-medium text-primary">{t("topBar.topUp")}</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openSettingsModal()}>
              <GearSixIcon />
              {t("topBar.settings")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <SaveStatusText isSaving={isSaving} saveStatus={saveStatus} onSave={onSave} />
      <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
      <CreditsReadout credits={credits} />
    </div>
  );
}

export function CanvasTopBar({ projectId, ...menuProps }: CanvasTopBarProps) {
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
          <div className="pointer-events-auto flex min-w-0 shrink items-center">
            <ProjectMenu {...menuProps} />
          </div>
          <div className="pointer-events-auto ml-auto flex shrink-0 items-center gap-2">
            <OwnerReviewControls
              projectId={projectId}
              onPublishToExplore={() => setIsPublishOpen(true)}
            />
          </div>
        </div>
      </div>
      <PublishModal projectId={projectId} open={isPublishOpen} onOpenChange={setIsPublishOpen} />
    </>
  );
}
