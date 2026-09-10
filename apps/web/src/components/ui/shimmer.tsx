import { cn } from "@/lib/utils";
import type { ComponentProps } from "react";

export function Shimmer({
  active = true,
  className,
  ...props
}: ComponentProps<"span"> & { active?: boolean }) {
  return <span {...props} className={cn(className, active && "text-shimmer")} />;
}
