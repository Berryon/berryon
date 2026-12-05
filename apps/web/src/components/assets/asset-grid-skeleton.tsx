import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/common/berryon-loader";

export function AssetGridSkeleton({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation("assets");
  const columns = compact
    ? "grid-cols-[repeat(auto-fill,minmax(128px,1fr))]"
    : "grid-cols-[repeat(auto-fill,minmax(160px,1fr))]";
  return (
    <div role="status" aria-busy="true" className={`grid gap-3 ${columns}`}>
      <span className="sr-only">{t("loadingAssets")}</span>
      {["first", "second", "third", "fourth", "fifth", "sixth"].map((slot) => (
        <Skeleton key={slot} className="aspect-square rounded-lg" />
      ))}
    </div>
  );
}
