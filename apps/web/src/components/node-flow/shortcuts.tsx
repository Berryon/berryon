import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { FlowIcon } from "./flow-icons";
import { nodeFlowWheelGuard } from "./wheel-guard";

/** A key cap, or a pointer gesture drawn as an icon/animation. */
export type NodeFlowShortcutKey = string | "mouse" | "zoomGesture" | "panGesture";

export interface NodeFlowShortcutSection {
  heading: string;
  /** Optional note under the heading (translation key). */
  note?: string;
  rows: readonly { label: string; keys: readonly NodeFlowShortcutKey[] }[];
}

export function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") return true;
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    "";
  return /mac|iphone|ipad/i.test(platform || navigator.userAgent);
}

/**
 * The shortcuts the canvas actually implements (use-node-flow-editor.ts, the React Flow props in
 * pages/node-flow/index.tsx and video-player.tsx). Keys follow the platform: ⌘/⇧/⌫ on macOS,
 * Ctrl/Shift/Backspace elsewhere.
 */
export function nodeFlowShortcutSections(mac: boolean): NodeFlowShortcutSection[] {
  const mod = mac ? "⌘" : "Ctrl";
  const shift = mac ? "⇧" : "Shift";
  return [
    {
      heading: "basics",
      rows: [
        { label: "delete", keys: [mac ? "⌫" : "Backspace"] },
        { label: "undo", keys: [mod, "Z"] },
        { label: "redo", keys: [shift, mod, "Z"] },
        { label: "copy", keys: [mod, "C"] },
        { label: "paste", keys: [mod, "V"] },
        { label: "duplicate", keys: [mod, "D"] },
        { label: "multiselect", keys: [shift, "mouse"] },
        { label: "deselect", keys: ["Esc"] },
      ],
    },
    {
      heading: "zoom",
      rows: [
        { label: "zoomIn", keys: [mod, "+"] },
        { label: "zoomOut", keys: [mod, "-"] },
        { label: "keyboardZoom", keys: [mod, "mouse"] },
        { label: "trackpadZoom", keys: ["zoomGesture"] },
      ],
    },
    {
      heading: "pan",
      rows: [
        { label: "keyboardPan", keys: ["Space", "mouse"] },
        { label: "trackpadPan", keys: ["panGesture"] },
      ],
    },
    {
      heading: "video",
      note: "videoNote",
      rows: [
        { label: "videoPlay", keys: ["Space"] },
        { label: "videoSeek", keys: ["←", "→"] },
        { label: "videoSeekLarge", keys: [shift, "←", "→"] },
        { label: "videoVolume", keys: [shift, "↑", "↓"] },
        { label: "videoMute", keys: ["M"] },
      ],
    },
  ];
}

function ShortcutKeys({ keys }: { keys: readonly NodeFlowShortcutKey[] }) {
  return (
    <span className="nf-shortcut-keys">
      {keys.map((key) => {
        if (key === "mouse")
          return (
            <span className="nf-shortcut-gesture" key={key}>
              <FlowIcon name="shortcut-mouse" />
            </span>
          );
        if (key === "zoomGesture" || key === "panGesture")
          return (
            <span className="nf-shortcut-gesture" key={key}>
              <img
                src={
                  key === "zoomGesture"
                    ? "/assets/node-flow/source-zoom.gif"
                    : "/assets/node-flow/source-double-click.gif"
                }
                alt=""
              />
            </span>
          );
        return <kbd key={key}>{key}</kbd>;
      })}
    </span>
  );
}

/** Keyboard shortcuts dialog opened by the "?" button in the bottom-left controls. */
export function NodeFlowShortcutsDialog({
  children,
  open,
  onOpenChange,
}: {
  children: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const sections = nodeFlowShortcutSections(isMacPlatform());
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {children}
      <DialogContent
        ref={nodeFlowWheelGuard}
        closeLabel={t("close")}
        srDescription={t("shortcuts.description")}
        className="nf-shortcuts-dialog nodrag nowheel flex max-h-[min(640px,calc(100dvh-32px))] w-[680px] max-w-[calc(100vw-32px)] flex-col gap-4 overflow-y-auto p-6"
        data-node-flow-shortcuts="true"
      >
        <DialogTitle className="flex items-center gap-2 text-base font-semibold">
          <FlowIcon name="help-shortcuts" className="size-4" />
          {t("workbench.shortcuts")}
        </DialogTitle>
        <div className="nf-shortcuts-grid">
          {sections.map((section) => (
            <section key={section.heading} aria-labelledby={`nf-shortcuts-${section.heading}`}>
              <h3 id={`nf-shortcuts-${section.heading}`}>{t(`shortcuts.${section.heading}`)}</h3>
              {section.note && (
                <p className="nf-shortcuts-note">{t(`shortcuts.${section.note}`)}</p>
              )}
              {section.rows.map((row) => (
                <div className="nf-shortcut-row" key={row.label}>
                  <span>{t(`shortcuts.${row.label}`)}</span>
                  <ShortcutKeys keys={row.keys} />
                </div>
              ))}
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
