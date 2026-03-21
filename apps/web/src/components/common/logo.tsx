import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { Link } from "react-router-dom";

interface LogoProps {
  className?: string;
}

export function Logo({ className }: LogoProps) {
  return (
    <Link
      to={ROUTES.HOME}
      className={cn("inline-flex items-center gap-2.5 text-foreground", className)}
    >
      <span className="grid h-7 w-7 place-items-center rounded-md border border-white/15 bg-white/5 text-xs font-semibold tracking-[0.18em]">
        B
      </span>
      <span className="text-sm font-semibold tracking-[0.18em] uppercase">Berryon</span>
    </Link>
  );
}
