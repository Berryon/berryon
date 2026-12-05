import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { ExploreDetailSkeleton } from "./explore-detail-skeleton";

const ExploreDetailContent = lazy(() =>
  import("./explore-detail-content").then((m) => ({ default: m.ExploreDetailContent })),
);

interface ExploreDetailRouteProps {
  presentation: "modal" | "page";
}

export function ExploreDetailRoute({ presentation }: ExploreDetailRouteProps) {
  const { slugOrId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useTranslation("projects");
  const initialAssetId = searchParams.get("asset") ?? undefined;

  const handleClose = () => {
    navigate(-1);
  };

  const content = (
    <Suspense fallback={<ExploreDetailSkeleton label={t("explore.detail.loading")} />}>
      <ExploreDetailContent
        slugOrId={slugOrId}
        initialAssetId={initialAssetId}
        presentation={presentation}
      />
    </Suspense>
  );

  if (presentation === "modal") {
    return (
      <Dialog open onOpenChange={(open) => !open && handleClose()}>
        <DialogContent
          closeLabel={t("explore.detail.actions.close")}
          srTitle={t("explore.detail.a11yTitle")}
          srDescription={t("explore.detail.a11yDescription")}
          className="flex max-h-[min(92vh,860px)] w-[min(94vw,1180px)] max-w-none flex-col gap-0 overflow-hidden border border-border/80 bg-[rgba(17,17,20,0.94)] p-0 text-foreground shadow-[0_28px_60px_rgba(0,0,0,0.36)] backdrop-blur-xl"
        >
          {content}
        </DialogContent>
      </Dialog>
    );
  }

  return content;
}
