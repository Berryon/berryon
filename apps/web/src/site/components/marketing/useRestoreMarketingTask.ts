import { useEffect, useEffectEvent, useRef } from "react";
import { getMarketingToolTask } from "@/lib/marketing-tool-client";
import {
  type MarketingToolTaskSummary,
  readStorage,
  removeStorage,
  writeStorage,
} from "../../lib/marketing-tools-api";

export function useRestoreMarketingTask({
  ready,
  ownerKey,
  legacyKey,
  canRestore,
  onRestore,
}: {
  ready: boolean;
  ownerKey: string;
  legacyKey: string | undefined;
  canRestore: () => boolean;
  onRestore: (task: MarketingToolTaskSummary) => void;
}) {
  const attempted = useRef<{ key: string; id: string } | null>(null);
  const allowed = useEffectEvent((key: string) => ready && ownerKey === key && canRestore());
  const receive = useEffectEvent(onRestore);
  useEffect(() => {
    if (attempted.current?.key !== ownerKey) attempted.current = null;
    if (!ready || !allowed(ownerKey)) return;
    const ownedId = readStorage(ownerKey);
    const id = ownedId ?? (legacyKey ? readStorage(legacyKey) : null);
    if (!id || (attempted.current?.key === ownerKey && attempted.current.id === id)) return;
    attempted.current = { key: ownerKey, id };
    let cancelled = false;
    let settled = false;
    async function restore(taskId: string) {
      try {
        const task = await getMarketingToolTask(taskId);
        if (cancelled || !allowed(ownerKey) || readStorage(ownerKey) !== ownedId) return;
        settled = true;
        if (!task) {
          // An unscoped ID can belong to another account. Only its owner can migrate it.
          if (ownedId) removeStorage(ownerKey);
          return;
        }
        if (!ownedId && legacyKey) {
          if (readStorage(legacyKey) !== taskId) return;
          writeStorage(ownerKey, taskId);
          if (readStorage(ownerKey) === taskId) removeStorage(legacyKey);
        }
        receive(task);
      } catch {
        if (!cancelled) attempted.current = null;
      }
    }
    void restore(id);
    return () => {
      cancelled = true;
      if (!settled) attempted.current = null;
    };
  }, [ready, ownerKey, legacyKey]);
}
