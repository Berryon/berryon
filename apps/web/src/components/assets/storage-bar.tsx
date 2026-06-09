import { useStorageUsage } from "@/hooks/use-assets";
import { useTranslation } from "react-i18next";

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i > 1 ? 1 : 0)} ${units[i]}`;
}

export function StorageBar() {
  const { t } = useTranslation("assets");
  const { data } = useStorageUsage();

  if (!data) return null;

  const percent = Math.min(
    (data.workspaceStorageBytes / data.workspaceStorageLimitBytes) * 100,
    100,
  );
  const totalCount = (data.imageCount ?? 0) + (data.videoCount ?? 0) + (data.promptCount ?? 0);

  return (
    <div className="flex items-center gap-3">
      <div className="h-1.5 w-24 rounded-full bg-muted">
        <div className="h-full rounded-full bg-foreground/60" style={{ width: `${percent}%` }} />
      </div>
      <span className="text-xs tabular-nums text-muted-foreground">
        {t("storage.withCount", {
          used: formatBytes(data.workspaceStorageBytes),
          limit: formatBytes(data.workspaceStorageLimitBytes),
          count: totalCount,
        })}
      </span>
    </div>
  );
}
