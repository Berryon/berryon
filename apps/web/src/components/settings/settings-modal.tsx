import {
  ClockCounterClockwise,
  CreditCard,
  HardDrives,
  Key,
  Sparkle,
  User,
  X,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { env } from "@/env";
import { useDesktopAccount } from "@/lib/desktop-account";
import { cn } from "@/lib/utils";
import { ByokSettingsPanel } from "./byok-settings-panel";
import { AccountTab } from "./tabs/account-tab";
import { AiServiceTab } from "./tabs/ai-service-tab";
import { BillingTab } from "./tabs/billing-tab";
import { StorageTab } from "./tabs/storage-tab";
import { UsageTab } from "./tabs/usage-tab";

export type SettingsTab = "account" | "billing" | "usage" | "storage" | "byok";

interface SettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeTab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
  selfHostMode?: boolean;
}

export function SettingsModal({
  open,
  onOpenChange,
  activeTab,
  onTabChange,
  selfHostMode = env.VITE_SELF_HOST_MODE,
}: SettingsModalProps) {
  const { t } = useTranslation("settings");
  const desktopAccount = useDesktopAccount();

  const tabConfig: { id: SettingsTab; label: string; icon: typeof Key }[] = [
    { id: "account" as const, label: t("page.tabs.account"), icon: User },
    // Self-host mode has no balance, so there is nothing to bill.
    ...(selfHostMode
      ? []
      : [
          { id: "billing" as const, label: t("page.tabs.billing"), icon: CreditCard },
          { id: "usage" as const, label: t("page.tabs.usage"), icon: ClockCounterClockwise },
        ]),
    { id: "storage" as const, label: t("page.tabs.storage"), icon: HardDrives },
    ...(selfHostMode && !desktopAccount
      ? [{ id: "byok" as const, label: t("page.tabs.byok"), icon: Key }]
      : []),
  ];
  if (desktopAccount)
    tabConfig.splice(1, 0, { id: "byok", label: t("page.tabs.aiService"), icon: Sparkle });
  const isBalanceTab = activeTab === "billing" || activeTab === "usage";
  const requestedTab = desktopAccount && isBalanceTab ? "byok" : activeTab;

  const availableTab = tabConfig.find((tab) => tab.id === requestedTab) ?? tabConfig[0];
  const effectiveTab: SettingsTab = availableTab.id;
  const activeLabel = availableTab.label;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        className="max-w-4xl gap-0 overflow-hidden p-0"
        style={{ zIndex: 550 }}
      >
        <DialogTitle className="sr-only">{t("page.title")}</DialogTitle>
        <DialogDescription className="sr-only">{t("page.description")}</DialogDescription>

        <div className="flex min-w-0 flex-col md:flex-row h-[min(580px,calc(100vh-82px))] md:h-[min(672px,calc(100vh-82px))]">
          <div className="shrink-0 border-b border-border/70 md:border-b-0 md:border-r md:border-border/70 bg-muted/30 p-3 md:w-48">
            <div className="hidden md:block px-2 pb-3">
              <h2 className="text-lg font-semibold">{t("page.title")}</h2>
            </div>

            <div className="flex items-center justify-between md:hidden">
              <h2 className="px-2 text-lg font-semibold">{t("page.title")}</h2>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="rounded-sm p-1 opacity-70 transition-opacity hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex gap-1 overflow-x-auto md:flex-col md:overflow-x-visible">
              {tabConfig.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap",
                    effectiveTab === tab.id
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:bg-background/50 hover:text-foreground",
                  )}
                >
                  <tab.icon className="h-4 w-4 shrink-0" />
                  <span className="hidden md:inline">{tab.label}</span>
                </button>
              ))}
            </nav>
          </div>

          <div className="flex min-w-0 flex-1 flex-col min-h-0">
            <div className="hidden md:flex items-center justify-between border-b border-border/70 px-6 py-4">
              <h3 className="text-lg font-semibold">{activeLabel}</h3>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="rounded-sm p-1 opacity-70 transition-opacity hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tab content — each tab controls its own scroll */}
            <div className="flex-1 min-h-0 overflow-hidden">
              {effectiveTab === "account" && (
                <div className="h-full overflow-y-auto px-6 py-6">
                  <AccountTab selfHostMode={selfHostMode} />
                </div>
              )}
              {effectiveTab === "billing" && (
                <div className="h-full overflow-y-auto px-6 py-6">
                  <BillingTab />
                </div>
              )}
              {effectiveTab === "usage" && <UsageTab />}
              {effectiveTab === "storage" && (
                <div className="h-full overflow-y-auto px-6 py-6">
                  <StorageTab />
                </div>
              )}
              {selfHostMode && effectiveTab === "byok" && (
                <div className="h-full overflow-y-auto px-6 py-6">
                  {desktopAccount ? (
                    <AiServiceTab account={desktopAccount} />
                  ) : (
                    <ByokSettingsPanel />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
