import type { DeliverableStatus } from "@repo/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, quietApi, unwrap } from "@/lib/api";
import { submitGenerationCommand } from "@/lib/generation-command-headers";
import { getGenerationTaskPollDelayMs } from "../generation-task-sync-utils";

import { hasPendingDeliveryWork } from "./delivery-state";

export type Delivery = DeliverableStatus;
export type DeliverySlot = Delivery["slots"][number];
export type DeliveryAsset = Delivery["manifest"][number];

export interface SlotRedo {
  projectId: string;
  deliverableId: string;
  slotKey: string;
  expectedAttempt: number;
  listedMicroUsd: number;
}

export interface RedoQuote extends SlotRedo {
  quoteToken: string;
  microUsd: number;
  expiresAt: string;
}

export interface ProjectLedger {
  deliveries: readonly Delivery[];
  quoteRedo: (slot: SlotRedo) => Promise<RedoQuote>;
  confirmRedo: (quote: RedoQuote) => Promise<void>;
}

export function useDeliveryStatus(projectId: string | null) {
  const queryKey = ["deliverables", projectId];
  return useQuery({
    enabled: Boolean(projectId),
    queryKey,
    queryFn: async ({ signal }) => {
      if (!projectId) return [];
      const result = await unwrap(
        quietApi.api.agent.deliverables.status.$post({ json: { projectId } }, { init: { signal } }),
      );
      return result.deliverables;
    },
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: ({ state }) => {
      const active = state.data?.some(hasPendingDeliveryWork);
      return active || state.status === "error"
        ? getGenerationTaskPollDelayMs(state.fetchFailureCount)
        : false;
    },
  });
}
export function useDeliveryLedger(projectId: string): ProjectLedger {
  const client = useQueryClient();
  const queryKey = ["deliverables", projectId];
  const status = useDeliveryStatus(projectId);
  return {
    deliveries: status.data ?? [],
    async quoteRedo(slot) {
      const json = { projectId, deliverableId: slot.deliverableId, slotKey: slot.slotKey };
      const quote = await unwrap(api.api.agent.deliverables["quote-retry"].$post({ json }));
      return { ...slot, ...quote };
    },
    async confirmRedo({ deliverableId, slotKey, quoteToken }) {
      try {
        await submitGenerationCommand((headers) =>
          unwrap(
            api.api.agent.deliverables.retry.$post(
              { json: { projectId, deliverableId, slotKey, quoteToken } },
              { headers },
            ),
          ),
        );
      } finally {
        await client.invalidateQueries({ queryKey });
      }
    },
  };
}
