import * as Popover from "@radix-ui/react-popover";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useId, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./save-status.css";

function PersistAlertIcon() {
  return (
    <svg
      className="nf-persist-alert"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </svg>
  );
}

function PersistErrorPopover({
  onRetry,
  portalContainer,
  reducedMotion,
}: {
  onRetry?: () => void;
  portalContainer: HTMLElement | null;
  reducedMotion: boolean | null;
}) {
  const { t } = useTranslation("nodeFlow");
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  useLayoutEffect(() => nodeFlowWheelGuard(content), [content]);
  const spring = { type: "spring" as const, stiffness: 520, damping: 38 };
  // Motion 13 normalizes native opacity springs to 100, so scale the source's 0–1 rest thresholds.
  const menuTransition = reducedMotion
    ? { duration: 0 }
    : { ...spring, opacity: { ...spring, restSpeed: 1, restDelta: 0.5 } };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="nf-persist-trigger"
          aria-label={t("persist.failed")}
          onClick={onRetry}
        >
          <span className="nf-persist-glyph" aria-hidden="true">
            <PersistAlertIcon />
          </span>
        </button>
      </Popover.Trigger>
      {portalContainer && (
        <Popover.Portal container={portalContainer}>
          <Popover.Content
            ref={setContent}
            className="nf-persist-popover"
            side="bottom"
            align="start"
            sideOffset={8}
            collisionPadding={8}
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
          >
            <AnimatePresence>
              {open && (
                <motion.div
                  className="nf-persist-menu"
                  initial={reducedMotion ? false : { opacity: 0, scale: 0.98, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: -4 }}
                  transition={menuTransition}
                >
                  <span className="nf-persist-menu-icon" aria-hidden="true">
                    <PersistAlertIcon />
                  </span>
                  <span className="nf-persist-copy">
                    <strong id={titleId}>{t("persist.failed")}</strong>
                    <span id={descriptionId}>{t("persist.description")}</span>
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </Popover.Content>
        </Popover.Portal>
      )}
    </Popover.Root>
  );
}

export function NodeFlowSaveStatus({
  failed,
  onRetry,
  portalContainer,
}: {
  failed: boolean;
  onRetry?: () => void;
  portalContainer: HTMLElement | null;
}) {
  const reducedMotion = useReducedMotion();
  const [cluster, setCluster] = useState<HTMLSpanElement | null>(null);
  useLayoutEffect(() => nodeFlowWheelGuard(cluster), [cluster]);
  const clusterEase = [0.215, 0.61, 0.355, 1] as const;

  return (
    <AnimatePresence initial={false}>
      {failed && (
        <motion.span
          key="persist-error"
          ref={setCluster}
          className="nf-persist-cluster"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{
            opacity: 0,
            scale: 0.95,
            transition: { duration: reducedMotion ? 0 : 0.13, ease: clusterEase },
          }}
          transition={{ duration: reducedMotion ? 0 : 0.16, ease: clusterEase }}
        >
          <PersistErrorPopover
            onRetry={onRetry}
            portalContainer={portalContainer}
            reducedMotion={reducedMotion}
          />
        </motion.span>
      )}
    </AnimatePresence>
  );
}
