import { type ReactNode, useState } from "react";
import { Outlet } from "react-router";
import { FeedbackDialog } from "@/components/common/feedback-dialog";
import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { ImpersonationBanner } from "@/components/layout/impersonation-banner";
import { ReleaseLaunchBar } from "@/components/layout/release-launch-bar";
import { env } from "@/env";
import { cn } from "@/lib/utils";

interface AppFrameProps {
  children?: ReactNode;
  selfHostMode?: boolean;
}

const SHELL_TOP = "calc(var(--impersonation-height, 0px) + var(--launch-bar-height, 0px))";

export function AppFrame({ children, selfHostMode = env.VITE_SELF_HOST_MODE }: AppFrameProps) {
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const handleOpenFeedback = () => {
    setIsFeedbackOpen(true);
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <ImpersonationBanner />
      <ReleaseLaunchBar fixed allowDialog />
      <div className="relative flex min-h-screen" style={{ paddingTop: SHELL_TOP }}>
        <div
          className={cn(
            "hidden transition-[width] duration-200 lg:fixed lg:left-0 lg:block",
            isSidebarExpanded ? "lg:w-[232px]" : "lg:w-[80px]",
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
            "flex min-w-0 flex-1 flex-col overflow-hidden px-3 pb-3 pt-3 transition-[margin-left] duration-200 sm:px-4 lg:px-6 lg:pb-6 lg:pt-4",
            isSidebarExpanded ? "lg:ml-[232px]" : "lg:ml-[80px]",
          )}
        >
          <AppHeader onOpenFeedback={handleOpenFeedback} selfHostMode={selfHostMode} />
          <main data-release-campaign-ready className="flex-1 overflow-auto pt-3 lg:pt-0">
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
