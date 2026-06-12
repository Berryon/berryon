import { cn } from "@/lib/utils";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

type AppContentShellElement = "div" | "section";
type AppContentShellVariant = "page" | "workspace";
type AppContentShellMaxWidth = "6xl" | "7xl" | "wide" | "full";
type AppContentShellSpacing = "none" | "compact" | "normal";

interface AppContentShellProps extends ComponentPropsWithoutRef<"section"> {
  as?: AppContentShellElement;
  children: ReactNode;
  maxWidth?: AppContentShellMaxWidth;
  spacing?: AppContentShellSpacing;
  variant?: AppContentShellVariant;
}

const maxWidthClass: Record<AppContentShellMaxWidth, string> = {
  "6xl": "max-w-6xl",
  "7xl": "max-w-7xl",
  wide: "max-w-[1480px]",
  full: "max-w-none",
};

const pageSpacingClass: Record<AppContentShellSpacing, string> = {
  none: "",
  compact: "px-3 py-6 sm:px-5 lg:px-7",
  normal: "px-5 py-8 sm:px-6",
};

const workspaceHeightClass: Record<AppContentShellSpacing, string> = {
  none: "h-[calc(100vh-104px)]",
  compact: "mt-4 h-[calc(100vh-120px)]",
  normal: "mt-6 h-[calc(100vh-128px)]",
};

export function AppContentShell({
  as: Component = "section",
  children,
  className,
  maxWidth = "7xl",
  spacing = "normal",
  variant = "page",
  ...props
}: AppContentShellProps) {
  const variantClass =
    variant === "workspace"
      ? cn(
          "mx-auto flex min-h-[640px] w-full flex-col overflow-hidden",
          maxWidthClass[maxWidth],
          workspaceHeightClass[spacing],
        )
      : cn("mx-auto w-full", maxWidthClass[maxWidth], pageSpacingClass[spacing]);

  return (
    <Component className={cn(variantClass, className)} data-app-content-shell={variant} {...props}>
      {children}
    </Component>
  );
}
