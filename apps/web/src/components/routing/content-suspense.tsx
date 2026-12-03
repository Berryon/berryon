import { type ReactNode, Suspense } from "react";
import { useLocation } from "react-router";
import { BerryonLoader } from "@/components/common/berryon-loader";

export function ContentSuspense({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <Suspense
      key={pathname}
      fallback={
        <div className="grid min-h-64 place-items-center">
          <BerryonLoader size="region" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
