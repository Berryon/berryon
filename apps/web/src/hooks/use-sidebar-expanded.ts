import { useCallback, useState } from "react";

const STORAGE_KEY = "berryon:sidebar-expanded";

function readExpanded(key: string): boolean {
  try {
    return window.localStorage.getItem(key) !== "false";
  } catch {
    return true;
  }
}

export function useSidebarExpanded(key = STORAGE_KEY) {
  const [expanded, setExpanded] = useState(() => readExpanded(key));
  const change = useCallback(
    (next: boolean) => {
      setExpanded(next);
      try {
        window.localStorage.setItem(key, String(next));
      } catch {
        return;
      }
    },
    [key],
  );
  return [expanded, change] as const;
}
