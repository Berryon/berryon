import type { StudioLocale } from "./studio-models";

export function StudioEmptyState({
  locale,
  onResetFilters,
}: {
  locale: StudioLocale;
  onResetFilters: () => void;
}) {
  const isZh = locale === "zh-CN";
  return (
    <div className="py-24 text-center">
      <p className="text-sm text-foreground">{isZh ? "这里还没有作品" : "Nothing here yet"}</p>
      <button
        type="button"
        onClick={onResetFilters}
        className="mt-3 h-8 rounded-lg bg-white/[0.08] px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-white/[0.12] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        {isZh ? "查看全部作品" : "Show all work"}
      </button>
    </div>
  );
}
