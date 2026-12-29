import { Desktop, FileText, FolderOpen, Warning } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { StorageCard } from "../storage-card";

interface DesktopInfoSnapshot {
  isDesktop: true;
  appVersion: string;
  platform: string;
  arch: string;
  dataDir: string;
  mediaDir: string;
  logsDir: string;
  allowLocalByokUrls: boolean;
  weakSecretStorage?: boolean;
}

interface DesktopBridge {
  getInfo(): Promise<DesktopInfoSnapshot>;
  openDataDir(): Promise<void>;
  openLogsDir(): Promise<void>;
  updateSettings(patch: { allowLocalByokUrls?: boolean }): Promise<{ restartRequired: boolean }>;
  relaunch(): Promise<void>;
}

function getDesktopBridge(): DesktopBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as Window & { berryonDesktop?: DesktopBridge }).berryonDesktop;
}

export function StorageTab() {
  const { t } = useTranslation("settings");
  const [desktopInfo, setDesktopInfo] = useState<DesktopInfoSnapshot | null>(null);
  const [savingLocalByok, setSavingLocalByok] = useState(false);

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge) return;
    let active = true;
    void bridge
      .getInfo()
      .then((info) => {
        if (active) setDesktopInfo(info);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const handleToggleLocalByok = async (checked: boolean) => {
    const bridge = getDesktopBridge();
    if (!bridge || !desktopInfo) return;
    setSavingLocalByok(true);
    try {
      const result = await bridge.updateSettings({ allowLocalByokUrls: checked });
      setDesktopInfo({ ...desktopInfo, allowLocalByokUrls: checked });
      if (result.restartRequired) {
        toast.info(t("desktop.restartRequired"));
      } else {
        toast.success(t(checked ? "desktop.localByokEnabled" : "desktop.localByokDisabled"));
      }
    } catch {
      toast.error(t("desktop.updateFailed"));
    } finally {
      setSavingLocalByok(false);
    }
  };

  const bridge = getDesktopBridge();

  return (
    <div className="space-y-6">
      <StorageCard />
      {bridge && desktopInfo ? (
        <div className="bg-card border border-border rounded-lg p-5 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Desktop className="h-4 w-4 text-muted-foreground" />
                <h4 className="text-sm font-semibold text-foreground">{t("desktop.title")}</h4>
              </div>
              <p className="text-xs text-muted-foreground">{t("desktop.subtitle")}</p>
            </div>
            <span className="text-xs tabular-nums text-muted-foreground">
              v{desktopInfo.appVersion} · {desktopInfo.platform}/{desktopInfo.arch}
            </span>
          </div>

          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">{t("desktop.dataDirLabel")}</Label>
            <div className="rounded-md border border-border bg-muted/40 px-3 py-2 font-mono text-xs break-all text-foreground">
              {desktopInfo.dataDir}
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="outline" size="sm" onClick={() => void bridge.openDataDir()}>
                <FolderOpen className="h-4 w-4" />
                {t("desktop.openDataFolder")}
              </Button>
              <Button variant="outline" size="sm" onClick={() => void bridge.openLogsDir()}>
                <FileText className="h-4 w-4" />
                {t("desktop.openLogsFolder")}
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
            <div className="space-y-0.5">
              <Label htmlFor="desktop-allow-local-byok" className="text-sm font-medium">
                {t("desktop.localByokTitle")}
              </Label>
              <p className="text-xs text-muted-foreground">{t("desktop.localByokDescription")}</p>
            </div>
            <Switch
              id="desktop-allow-local-byok"
              checked={desktopInfo.allowLocalByokUrls}
              disabled={savingLocalByok}
              onCheckedChange={(checked) => void handleToggleLocalByok(checked)}
            />
          </div>

          {desktopInfo.weakSecretStorage ? (
            <div className="flex items-start gap-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-700 dark:text-amber-300">
              <Warning className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{t("desktop.weakSecretStorageWarning")}</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
