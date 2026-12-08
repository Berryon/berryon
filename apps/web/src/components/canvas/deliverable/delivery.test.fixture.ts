import type { Delivery, DeliverySlot } from "./ledger-adapter";

export function deliveryFixture(
  projectId: string,
  phase: "partial" | "failed" | "complete",
): Delivery {
  const slots = ["hero.1", "detail.1", "detail.2", "lifestyle.1", "lifestyle.2"].map(
    (slotKey, i): DeliverySlot => {
      const role = slotKey.split(".")[0];
      let state: DeliverySlot["state"] = "running";
      if (i < 3 || phase === "complete") state = "ready";
      else if (phase === "failed") state = i === 4 ? "failed" : "paused";
      return {
        slotKey,
        name: {
          en: role[0].toUpperCase() + role.slice(1),
          "zh-CN": ["主图", "细节", "细节", "场景", "场景"][i],
        },
        attempt: 1,
        taskId: `10000000-0000-4000-8000-00000000000${i}`,
        state,
        artifact:
          state === "ready"
            ? {
                assetId: `20000000-0000-4000-8000-00000000000${i}`,
                url: `https://example.test/${slotKey}`,
                filename: `${slotKey.replace(".", "-")}.webp`,
                mimeType: "image/webp",
                width: 1000,
                height: 1000,
              }
            : null,
        failureReason: state === "failed" ? "Render failed" : null,
        microUsd: 4,
        dependsOn: [],
      };
    },
  );
  return {
    projectId,
    deliverableId: "30000000-0000-4000-8000-000000000001",
    title: "Ceramic dripper · Listing images",
    slots,
    runId: "40000000-0000-4000-8000-000000000001",
    submissionId: "50000000-0000-4000-8000-000000000001",
    skillId: "listing",
    version: "1",
    complete: phase === "complete",
    manifest: phase === "complete" ? slots.flatMap((s) => (s.artifact ? [s.artifact] : [])) : [],
  };
}
