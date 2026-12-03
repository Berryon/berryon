import { Skeleton } from "@/components/common/berryon-loader";

export function ExploreDetailSkeleton({ label }: { label: string }) {
  return (
    <section
      aria-label={label}
      aria-busy="true"
      className="mx-auto grid h-[min(92vh,860px)] w-full max-w-7xl grid-rows-[minmax(0,1fr)_auto] overflow-hidden rounded-2xl border border-border bg-card lg:grid-cols-[minmax(0,1fr)_420px] lg:grid-rows-1"
    >
      <div className="p-4 sm:p-6">
        <Skeleton className="h-full w-full rounded-xl" />
      </div>
      <div className="space-y-5 border-t border-border p-6 lg:border-t-0 lg:border-l">
        <Skeleton className="h-7 w-3/4" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-32 w-full" />
      </div>
    </section>
  );
}
