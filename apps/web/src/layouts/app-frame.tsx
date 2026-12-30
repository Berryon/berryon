import { type ReactNode, useState } from "react";
import { Outlet } from "react-router";
import { FeedbackDialog } from "@/components/common/feedback-dialog";
import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { ImpersonationBanner } from "@/components/layout/impersonation-banner";
import { ReleaseLaunchBar } from "@/components/layout/release-launch-bar";
import { env } from "@/env";
import { useSidebarExpanded } from "@/hooks/use-sidebar-expanded";
import { cn } from "@/lib/utils";

interface AppFrameProps {
  children?: ReactNode;
  fullBleed?: boolean;
  selfHostMode?: boolean;
}

const SHELL_TOP = "calc(var(--impersonation-height, 0px) + var(--launch-bar-height, 0px))";

export function AppFrame({
  children,
  fullBleed = false,
  selfHostMode = env.VITE_SELF_HOST_MODE,
}: AppFrameProps) {
  const [isSidebarExpanded, setIsSidebarExpanded] = useSidebarExpanded();
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const handleOpenFeedback = () => {
    setIsFeedbackOpen(true);
  };

  return (
    <div className={cn("relative min-h-screen bg-background", !fullBleed && "overflow-hidden")}>
      <ImpersonationBanner />
      <ReleaseLaunchBar fixed allowDialog />
      <div className="relative flex min-h-screen" style={{ paddingTop: SHELL_TOP }}>
        <div
          className={cn(
            "hidden transition-[width] duration-200 motion-reduce:transition-none lg:fixed lg:left-0 lg:block",
            isSidebarExpanded ? "lg:w-[216px]" : "lg:w-16",
          )}
          style={{
            top: SHELL_TOP,
            bottom: 0,
          }}
        >
          <AppSidebar
            expanded={isSidebarExpanded}
            onExpandedChange={setIsSidebarExpanded}
            onOpenFeedback={handleOpenFeedback}
            selfHostMode={selfHostMode}
          />
        </div>

        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col transition-[margin-left] duration-200 motion-reduce:transition-none",
            fullBleed
              ? "max-lg:px-3 max-lg:pt-3 sm:max-lg:px-4"
              : "overflow-hidden px-3 pb-3 pt-3 sm:px-4 lg:px-6 lg:pb-6 lg:pt-4",
            isSidebarExpanded ? "lg:ml-[216px]" : "lg:ml-16",
          )}
        >
          <AppHeader onOpenFeedback={handleOpenFeedback} selfHostMode={selfHostMode} />
          <main
            data-release-campaign-ready
            className={cn("flex-1", fullBleed ? "flex flex-col" : "overflow-auto pt-3 lg:pt-0")}
          >
            {children ?? <Outlet />}
          </main>
        </div>
      </div>
      {selfHostMode ? null : (
        <FeedbackDialog open={isFeedbackOpen} onOpenChange={setIsFeedbackOpen} />
      )}
    </div>
  );
}
