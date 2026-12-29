import { ArrowClockwiseIcon, ArrowSquareOutIcon, CloudSlashIcon } from "@phosphor-icons/react";
import { formatBalanceUsd } from "@repo/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  type DesktopAccountState,
  type DesktopAiSource,
  runDesktopAccount,
} from "@/lib/desktop-account";
import { BerryonAccountCard } from "../berryon-account-card";
import { ByokSettingsPanel } from "../byok-settings-panel";

function CloudPanel({ account }: { account: DesktopAccountState }) {
  const { t } = useTranslation(["settings", "common"]);
  const [refreshing, setRefreshing] = useState(false);
  const attempt = async (action: Promise<boolean>) => {
    if (!(await action)) toast.error(t("common:aiSteps.failed"));
  };
  const refresh = async () => {
    setRefreshing(true);
    await attempt(runDesktopAccount((bridge) => bridge.refresh()));
    setRefreshing(false);
  };
  const { balanceMicroUsd, offline } = account;

  return (
    <div className="space-y-4">
      {offline ? (
        <p role="status" className="flex items-start gap-2 text-sm text-muted-foreground">
          <CloudSlashIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t("aiService.offline")}
        </p>
      ) : null}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{t("aiService.balance")}</p>
            <div className="mt-1 flex h-9 items-center gap-1">
              {balanceMicroUsd === null ? (
                <span className="text-base text-muted-foreground">
                  {t("aiService.balanceUnknown")}
                </span>
              ) : (
                <span className="text-3xl font-semibold tracking-tight tabular-nums">
                  {formatBalanceUsd(balanceMicroUsd)}
                </span>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                disabled={refreshing}
                aria-label={t("aiService.refresh")}
                title={t("aiService.refresh")}
                onClick={() => void refresh()}
              >
                <ArrowClockwiseIcon />
              </Button>
            </div>
          </div>
          <Button onClick={() => void attempt(runDesktopAccount((bridge) => bridge.openTopUp()))}>
            {t("aiService.topUp")}
          </Button>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
          <p>{t("aiService.topUpHint")}</p>
          <Button
            variant="link"
            size="sm"
            className="h-7 px-0 text-xs text-foreground"
            onClick={() => void attempt(runDesktopAccount((bridge) => bridge.openUsage()))}
          >
            {t("aiService.usage")}
            <ArrowSquareOutIcon aria-hidden className="size-3.5!" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AiServiceTab({ account }: { account: DesktopAccountState }) {
  const { t } = useTranslation(["settings", "common"]);
  const signedIn = account.status === "signed_in";
  const current = account.aiSource ?? (account.required ? null : "byok");
  const [picked, setPicked] = useState<DesktopAiSource | null>(null);
  const shown = picked ?? (account.status === "connecting" ? "cloud" : current);

  const change = async (source: DesktopAiSource) => {
    setPicked(source);
    if (source === "cloud" && !signedIn) return;
    const done =
      source === account.aiSource ||
      (await runDesktopAccount((bridge) => bridge.setAiSource(source)));
    setPicked(null);
    if (!done) toast.error(t("common:aiSteps.failed"));
  };

  useEffect(() => {
    if (picked !== "cloud" || !signedIn || account.aiSource === "cloud") return;
    let active = true;
    void runDesktopAccount((bridge) => bridge.setAiSource("cloud")).then((done) => {
      if (!active) return;
      setPicked(null);
      if (!done) toast.error(t("common:aiSteps.failed"));
    });
    return () => {
      active = false;
    };
  }, [picked, signedIn, account.aiSource, t]);

  return (
    <Tabs
      value={shown ?? ""}
      activationMode="manual"
      onValueChange={(value) => void change(value as DesktopAiSource)}
    >
      <TabsList
        aria-label={t("aiService.source")}
        className="grid h-11 w-full grid-cols-2 rounded-xl"
      >
        <TabsTrigger value="cloud" className="h-9 rounded-lg">
          {t("aiService.cloud")}
        </TabsTrigger>
        <TabsTrigger value="byok" className="h-9 rounded-lg">
          {t("aiService.keys")}
        </TabsTrigger>
      </TabsList>
      <p className="mt-2 mb-5 min-h-4 text-xs text-muted-foreground">
        {t(shown ? "aiService.switchHint" : "aiService.choose")}
      </p>
      <TabsContent value="cloud">
        {signedIn ? <CloudPanel account={account} /> : <BerryonAccountCard account={account} />}
      </TabsContent>
      <TabsContent value="byok">
        <ByokSettingsPanel />
      </TabsContent>
    </Tabs>
  );
}
