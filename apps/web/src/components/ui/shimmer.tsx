import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Shimmer({
  active = true,
  className,
  ...props
}: ComponentProps<"span"> & { active?: boolean }) {
  return <span {...props} className={cn(className, active && "text-shimmer")} />;
}
