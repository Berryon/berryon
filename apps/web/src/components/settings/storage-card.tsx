import { useStorageUsage } from "@/hooks/use-assets";
import { useTranslation } from "react-i18next";

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i > 1 ? 1 : 0)} ${units[i]}`;
}

interface BarProps {
  label: string;
  used: number;
  limit: number;
}

function UsageBar({ label, used, limit }: BarProps) {
  const pct = limit > 0 ? Math.min((used / limit) * 100, 100) : 0;
  const nearFull = pct >= 80;
  return (
    <div>
      <div className="flex justify-between text-sm mb-1.5">
        <span className="text-foreground">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {formatBytes(used)} / {formatBytes(limit)}
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${
            nearFull ? "bg-destructive" : "bg-foreground/60"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function StorageCard() {
  const { t } = useTranslation("settings");
  const { data } = useStorageUsage();

  if (!data) return null;

  return (
    <div className="bg-card border border-border rounded-lg p-5 space-y-4">
      <div>
        <h4 className="text-sm font-semibold text-foreground">{t("storage.title")}</h4>
        <p className="text-xs text-muted-foreground mt-0.5">{t("storage.subtitle")}</p>
      </div>
      <div className="space-y-3">
        <UsageBar
          label={t("storage.canvas")}
          used={data.canvasUploadBytes ?? 0}
          limit={data.canvasLimitBytes ?? 0}
        />
        <UsageBar
          label={t("storage.library")}
          used={data.totalBytes}
          limit={data.limitBytes}
        />
      </div>
    </div>
  );
}
