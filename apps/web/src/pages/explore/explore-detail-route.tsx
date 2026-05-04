import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ExploreDetailContent } from "./explore-detail-content";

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

  if (presentation === "modal") {
    return (
      <Dialog open onOpenChange={(open) => !open && handleClose()}>
        <DialogContent
          hideCloseButton
          srTitle={t("explore.detail.a11yTitle")}
          srDescription={t("explore.detail.a11yDescription")}
          className="flex max-h-[min(92vh,860px)] w-[min(94vw,1180px)] max-w-none flex-col gap-0 overflow-hidden border border-border/80 bg-[rgba(17,17,20,0.94)] p-0 text-foreground shadow-[0_28px_60px_rgba(0,0,0,0.36)] backdrop-blur-xl"
        >
          <ExploreDetailContent
            slugOrId={slugOrId}
            initialAssetId={initialAssetId}
            presentation="modal"
            onClose={handleClose}
          />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <ExploreDetailContent slugOrId={slugOrId} initialAssetId={initialAssetId} presentation="page" />
  );
}
