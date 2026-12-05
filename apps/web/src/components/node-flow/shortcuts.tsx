import * as Popover from "@radix-ui/react-popover";
import { useTranslation } from "react-i18next";
import { FlowIcon } from "./flow-icons";

export function NodeFlowShortcuts({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation("nodeFlow");
  const row = (label: string, keys: string[]) => (
    <div className="nf-workbench-shortcut-row" key={label}>
      <span>{t(`shortcuts.${label}`)}</span>
      <span className="nf-workbench-shortcut-keys">
        {keys.map((key) => {
          if (key === "mouse")
            return (
              <span className="nf-workbench-gesture" key={key}>
                <FlowIcon name="shortcut-mouse" />
              </span>
            );
          if (key === "zoomGesture" || key === "panGesture")
            return (
              <span className="nf-workbench-gesture" key={key}>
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
          return <kbd key={key}>{key === "hold" ? t("shortcuts.hold") : key}</kbd>;
        })}
      </span>
    </div>
  );
  const heading = (key: string) => <h3>{t(`shortcuts.${key}`)}</h3>;
  return (
    <Popover.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Popover.Anchor className="nf-workbench-shortcuts-anchor" />
      <Popover.Content
        className="nf-menu nf-workbench-shortcuts nodrag nowheel"
        side="top"
        align="center"
        sideOffset={0}
        collisionPadding={15}
        aria-label={t("workbench.shortcuts")}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <button
          type="button"
          className="nf-workbench-shortcuts-close"
          aria-label={t("close")}
          onClick={onClose}
        >
          <FlowIcon name="shortcut-close" />
        </button>
        <div className="nf-workbench-shortcuts-column">
          <section>
            {heading("basics")}
            {row("delete", ["⌫"])}
            {row("undo", ["⌘", "Z"])}
            {row("redo", ["⇧", "⌘", "Z"])}
            {row("copy", ["⌘", "C"])}
            {row("paste", ["⌘", "V"])}
            {row("multiselect", ["⇧", "mouse"])}
          </section>
          <section>
            {heading("zoom")}
            {row("zoomIn", ["⌘", "+"])}
            {row("zoomOut", ["⌘", "-"])}
            {row("keyboardZoom", ["⌘", "mouse"])}
            {row("trackpadZoom", ["zoomGesture"])}
          </section>
        </div>
        <div className="nf-workbench-shortcuts-column">
          <section>
            {heading("pan")}
            {row("keyboardPan", ["⌘", "Space", "mouse"])}
            {row("trackpadPan", ["panGesture"])}
          </section>
        </div>
      </Popover.Content>
    </Popover.Root>
  );
}
