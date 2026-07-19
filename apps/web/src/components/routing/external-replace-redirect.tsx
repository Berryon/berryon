import { LoadingScreen } from "@/components/loading-screen";
import { useEffect } from "react";

export function ExternalReplaceRedirect({ to }: { to: string }) {
  useEffect(() => {
    window.location.replace(to);
  }, [to]);

  return <LoadingScreen />;
}
