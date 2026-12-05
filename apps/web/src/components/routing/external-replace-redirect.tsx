import { useEffect } from "react";
import { LoadingScreen } from "@/components/loading-screen";

export function ExternalReplaceRedirect({ to }: { to: string }) {
  useEffect(() => {
    window.location.replace(to);
  }, [to]);

  return <LoadingScreen />;
}
