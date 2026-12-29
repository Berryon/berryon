import {
  ArrowLeftIcon,
  CaretDownIcon,
  CheckIcon,
  GearSixIcon,
  KeyIcon,
  LightningIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { formatBalanceUsd } from "@repo/shared";
import { type ReactNode, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { preloadGenerationTurnstile } from "@/components/auth/turnstile-widget";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { openSettingsModal } from "@/components/settings/settings-context";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InlineRenameInput } from "@/components/ui/inline-rename-input";
import { env } from "@/env";
import { useBalance } from "@/hooks/use-balance";
import { useUserMe } from "@/hooks/use-user-me";
import { useBillingEnabled } from "@/lib/billing-display";
import { useDesktopAccount } from "@/lib/desktop-account";
import { cn } from "@/lib/utils";

export type ProjectSaveStatus = "idle" | "saving" | "saved" | "error";

const LOW_BALANCE_MICRO_USD = 500_000;

function SaveStatusText({
  isSaving,
  saveStatus,
  onSave,
  iconOnly,
}: {
  isSaving: boolean;
  saveStatus: ProjectSaveStatus;
  onSave?: () => void;
  iconOnly: boolean;
}) {
  const { t } = useTranslation("canvas");
  if (saveStatus === "error" && !isSaving) {
    return (
      <button
        type="button"
        onClick={onSave}
        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium text-destructive transition-colors hover:bg-destructive/10"
        title={t(iconOnly ? "topBar.retrySave" : "page.saveFailed")}
      >
        <WarningCircleIcon aria-hidden="true" className="h-3.5 w-3.5" />
        <span className={iconOnly ? "sr-only" : undefined}>{t("topBar.retrySave")}</span>
      </button>
    );
  }
  const isBusy = isSaving || saveStatus === "saving";
  if (!isBusy && saveStatus !== "saved") return null;
  return (
    <span
      aria-live="polite"
      className="hidden shrink-0 items-center gap-1 pr-1 text-[11px] text-muted-foreground sm:inline-flex"
    >
      {isBusy ? (
        <BerryOrbit className="size-3" />
      ) : (
        <CheckIcon aria-hidden="true" className="size-3" />
      )}
      <span className={iconOnly ? "sr-only" : undefined}>
        {t(isBusy ? "topBar.saving" : "topBar.saved")}
      </span>
    </span>
  );
}

function BalanceReadout({ balanceMicroUsd }: { balanceMicroUsd: number | null | undefined }) {
  const { t } = useTranslation("canvas");
  const unknown = useDesktopAccount() ? "—" : "…";
  const isLow = balanceMicroUsd != null && balanceMicroUsd < LOW_BALANCE_MICRO_USD;
  return (
    <button
      type="button"
      onClick={() => openSettingsModal("billing")}
      title={t(isLow ? "topBar.addBalance" : "topBar.openBilling")}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs tabular-nums transition-colors hover:bg-accent/85",
        isLow ? "font-semibold text-primary" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <LightningIcon aria-hidden="true" className="h-3.5 w-3.5 text-primary" weight="fill" />
      {balanceMicroUsd == null ? unknown : formatBalanceUsd(balanceMicroUsd)}
    </button>
  );
}

function ByokKeysTrigger({ compact }: { compact: boolean }) {
  const { t } = useTranslation("canvas");
  return (
    <button
      type="button"
      onClick={() => openSettingsModal("byok")}
      title={t("shortcutsMenus.byokTooltip")}
      aria-label={t("shortcutsMenus.byokKeys")}
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
    >
      <KeyIcon aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
      {compact ? null : <span className="hidden sm:inline">{t("shortcutsMenus.byokKeys")}</span>}
    </button>
  );
}

export function ProjectBalance({ compact }: { compact: boolean }) {
  const { data: user } = useUserMe();
  const balance = useBalance(user);
  return useBillingEnabled() ? (
    <BalanceReadout balanceMicroUsd={balance} />
  ) : (
    <ByokKeysTrigger compact={compact} />
  );
}

export type ProjectMenuVariant = "floating" | "embedded";

const VARIANT_CLASS: Record<ProjectMenuVariant, string> = {
  floating: "h-10 rounded-full border border-border/80 bg-popover/75 px-1 backdrop-blur-md",
  embedded: "h-10",
};

export function ProjectMenuAccountItems() {
  const { t } = useTranslation("canvas");
  const { data: user } = useUserMe();
  const balanceMicroUsd = useBalance(user);
  const billingEnabled = useBillingEnabled();
  const unknown = useDesktopAccount() ? "—" : "…";
  return (
    <>
      {!billingEnabled ? (
        <DropdownMenuItem onSelectAfterClose={() => openSettingsModal("byok")}>
          <KeyIcon className="text-primary" />
          {t("shortcutsMenus.byokKeys")}
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem onSelectAfterClose={() => openSettingsModal("billing")}>
          <LightningIcon weight="fill" className="text-primary" />
          <span className="flex-1">{t("topBar.balance")}</span>
          <span className="tabular-nums text-muted-foreground">
            {balanceMicroUsd == null ? unknown : formatBalanceUsd(balanceMicroUsd)}
          </span>
          <span className="text-xs font-medium text-primary">{t("topBar.topUp")}</span>
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onSelectAfterClose={() => openSettingsModal()}>
        <GearSixIcon />
        {t("topBar.settings")}
      </DropdownMenuItem>
    </>
  );
}

export function ProjectMenuFrame({
  backTo,
  backLabel,
  projectName,
  maxNameLength,
  handoffScope,
  isRenaming,
  onRenamingChange,
  onRename,
  onSave,
  isSaving,
  saveStatus,
  onMenuOpen,
  variant,
  balanceInMenuOnPhone = false,
  balanceHidden = false,
  statusIconOnly = false,
  trailing,
  children,
}: {
  backTo: string;
  backLabel: string;
  projectName: string;
  maxNameLength: number;
  handoffScope: string | null;
  isRenaming: boolean;
  onRenamingChange: (renaming: boolean) => void;
  onRename?: (newName: string) => void;
  onSave?: () => void;
  isSaving: boolean;
  saveStatus: ProjectSaveStatus;
  onMenuOpen?: () => void;
  variant: ProjectMenuVariant;
  balanceInMenuOnPhone?: boolean;
  balanceHidden?: boolean;
  statusIconOnly?: boolean;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation("canvas");
  const { data: user } = useUserMe({ refetchOnWindowFocus: true, refetchOnMount: "always" });

  useEffect(() => {
    if (!user?.isAdmin || !env.VITE_TURNSTILE_SITE_KEY) return;
    void preloadGenerationTurnstile(env.VITE_API_URL).catch(() => undefined);
  }, [user?.isAdmin]);

  return (
    <div className={cn("flex min-w-0 items-center gap-0.5", VARIANT_CLASS[variant])}>
      <Link
        to={backTo}
        aria-label={backLabel}
        title={backLabel}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
      >
        <ArrowLeftIcon className="h-4 w-4" />
      </Link>
      <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
      {isRenaming ? (
        <InlineRenameInput
          label={t("topBar.rename")}
          className="h-8 w-40 min-w-0 rounded-full bg-background/0 px-2.5 text-sm font-medium text-foreground outline-hidden selection:bg-primary/30 selection:text-foreground"
          maxLength={maxNameLength}
          name={projectName}
          onRename={onRename}
          onDone={() => onRenamingChange(false)}
        />
      ) : (
        <DropdownMenu
          modal={false}
          handoffScope={handoffScope}
          onOpenChange={(open) => {
            if (open) onMenuOpen?.();
          }}
        >
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={t("topBar.projectMenu")}
              onDoubleClick={() => onRenamingChange(true)}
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
            style={{ zIndex: 320 }}
            className="w-60"
          >
            {children}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <SaveStatusText
        isSaving={isSaving}
        saveStatus={saveStatus}
        onSave={onSave}
        iconOnly={statusIconOnly}
      />
      <span
        className={cn(
          "contents",
          balanceInMenuOnPhone && "max-sm:hidden",
          balanceHidden && "hidden",
        )}
      >
        <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
        <ProjectBalance compact={variant === "embedded"} />
      </span>
      {trailing}
    </div>
  );
}
