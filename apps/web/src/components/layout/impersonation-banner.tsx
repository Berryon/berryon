import { Button } from "@/components/ui/button";
import { authClient, useSession } from "@/lib/auth-client";
import { getImpersonationState } from "@/lib/impersonation-session";
import { ROUTES } from "@/lib/routes";
import { SignOut, WarningDiamond } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

const BAR_HEIGHT_PX = 44;

export function ImpersonationBanner() {
  const { data: session } = useSession();
  const { t } = useTranslation("common");
  const [isStopping, setIsStopping] = useState(false);
  const impersonation = getImpersonationState(session);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.style.setProperty("--impersonation-height", impersonation ? `${BAR_HEIGHT_PX}px` : "0px");
    return () => root.style.setProperty("--impersonation-height", "0px");
  }, [impersonation]);

  if (!impersonation) return null;

  const handleStop = async () => {
    setIsStopping(true);
    try {
      const result = await authClient.admin.stopImpersonating();
      if (result.error) {
        toast.error(t("impersonation.stopFailed"));
        return;
      }
      window.location.assign(ROUTES.ADMIN);
    } catch {
      toast.error(t("impersonation.stopFailed"));
    } finally {
      setIsStopping(false);
    }
  };

  return (
    <aside
      className="fixed inset-x-0 top-0 z-[60] flex items-center border-b border-border bg-card px-3 text-sm text-card-foreground shadow-sm sm:px-5"
      style={{ height: BAR_HEIGHT_PX }}
      aria-live="polite"
    >
      <div className="mx-auto flex min-w-0 flex-1 items-center justify-center gap-2 sm:gap-3">
        <WarningDiamond
          className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
          weight="fill"
        />
        <span className="truncate">
          {t("impersonation.active", { email: impersonation.targetEmail })}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 shrink-0 gap-1.5 px-2 text-xs sm:px-2.5"
          disabled={isStopping}
          onClick={handleStop}
        >
          <SignOut className="h-3.5 w-3.5" />
          {isStopping ? t("impersonation.exiting") : t("impersonation.exit")}
        </Button>
      </div>
    </aside>
  );
}
