import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEditor, useValue } from "tldraw";
import { Button } from "@/components/ui/button";
import { OverlayLayer } from "@/components/ui/overlay-layer";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  deliveryShapeId,
  observeDeliveryDeletion,
  reconcileDelivery,
  removedShapes,
} from "./delivery-frame";
import { DeliveryStatus } from "./delivery-status";
import { type Delivery, type ProjectLedger, useDeliveryLedger } from "./ledger-adapter";

function DeliveryPanel({ delivery, ledger }: { delivery: Delivery; ledger: ProjectLedger }) {
  const editor = useEditor();
  const { t, i18n } = useTranslation(["canvas", "projects"]);
  const title = t(`projects:home.catalog.names.${delivery.skillId}`, {
    defaultValue: delivery.title,
  });
  const [failed, setFailed] = useState(false);
  const removed = useValue("removed delivery shapes", () => {
    const ids = new Set(removedShapes(editor));
    return [
      deliveryShapeId(delivery.deliverableId),
      ...delivery.slots.map((slot) => deliveryShapeId(delivery.deliverableId, slot.slotKey)),
    ].some((id) => ids.has(id) && !editor.getShape(id));
  }, [delivery, editor]);
  const reconcile = useCallback(
    async (restore = false) => {
      try {
        if (await reconcileDelivery(editor, delivery, restore, i18n.languages, title))
          requestCanvasSave();
        setFailed(false);
      } catch {
        setFailed(true);
      }
    },
    [delivery, editor, i18n.languages, title],
  );
  useEffect(() => {
    void reconcile();
  }, [reconcile]);
  return (
    <>
      <DeliveryStatus
        delivery={delivery}
        ledger={ledger}
        title={title}
        restore={() => void reconcile(true)}
        removed={removed}
      />
      {failed && (
        <Button variant="outline" onClick={() => void reconcile()}>
          {t("delivery.retryCanvas")}
        </Button>
      )}
    </>
  );
}

export function CanvasDeliveries({ projectId }: { projectId: string }) {
  const ledger = useDeliveryLedger(projectId);
  const { deliveries } = ledger;
  const current = deliveries.filter((delivery) => delivery.projectId === projectId);
  const active = current.length > 0;
  const editor = useEditor();
  useEffect(() => {
    // Saved shapes can be deleted while the project ledger is still loading.
    return observeDeliveryDeletion(editor, requestCanvasSave);
  }, [editor]);
  if (!active) return null;
  return (
    <OverlayLayer.Provider value={300}>
      <div
        className="pointer-events-auto absolute bottom-16 right-4 z-[300] grid grid-cols-1 max-h-[65%] w-[min(24rem,calc(100%-2rem))] gap-2 overflow-y-auto overscroll-contain text-foreground"
        onWheel={(e) => {
          e.stopPropagation();
          if (e.deltaX > 0) e.preventDefault();
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {current.map((delivery) => (
          <DeliveryPanel key={delivery.deliverableId} delivery={delivery} ledger={ledger} />
        ))}
      </div>
    </OverlayLayer.Provider>
  );
}
