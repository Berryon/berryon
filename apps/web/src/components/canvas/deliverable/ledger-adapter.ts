// Mirrors DeliverableStatus in B1's packages/shared/src/schemas/deliverable-execution.ts.
// Replace the wire type with its @repo/shared export when the branches integrate.
export interface DeliveryAsset {
  assetId: string;
  url: string;
  mimeType: string;
  filename: string;
  width: number;
  height: number;
}

export interface DeliverySlot {
  slotKey: string;
  name: { en: string; "zh-CN": string };
  state: "pending" | "running" | "ready" | "failed" | "blocked" | "paused";
  attempt: number;
  taskId: string | null;
  failureReason: string | null;
  credits: number;
  artifact: DeliveryAsset | null;
  dependsOn: string[];
}

export interface Delivery {
  deliverableId: string;
  projectId: string;
  runId: string;
  submissionId: string;
  skillId: string;
  version: string;
  title: string;
  complete: boolean;
  slots: DeliverySlot[];
  manifest: DeliveryAsset[];
}

export interface SlotRedo {
  projectId: string;
  deliverableId: string;
  slotKey: string;
  expectedAttempt: number;
  listedCredits: number;
}

export interface RedoQuote extends SlotRedo {
  quoteToken: string;
  credits: number;
  expiresAt: string;
}

export interface ProjectLedger {
  deliveries: readonly Delivery[];
  quoteRedo: (slot: SlotRedo) => Promise<RedoQuote>;
  confirmRedo: (quote: RedoQuote) => Promise<void>;
}

async function disconnected(): Promise<never> {
  throw new Error("No deliverable ledger connected");
}
const inactiveLedger: ProjectLedger = {
  deliveries: [],
  quoteRedo: disconnected,
  confirmRedo: disconnected,
};

export function useDeliveryLedger(_projectId: string): ProjectLedger {
  return inactiveLedger;
}
