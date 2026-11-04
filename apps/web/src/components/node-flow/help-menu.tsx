import * as Menu from "@radix-ui/react-dropdown-menu";
import { useCallback, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { createHelpMenuState, type HelpMenuItem, type HelpMenuState } from "./help-menu-state";
import { FlowIcon, type FlowIconName } from "./reference-icons";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./help-menu.css";

const items = ["updates", "tutorial", "connectAgent", "feedback", "shortcuts"] as const;
const icons: Record<HelpMenuItem, FlowIconName> = {
  updates: "help-updates",
  tutorial: "help-tutorial",
  connectAgent: "help-connect-agent",
  feedback: "help-feedback",
  shortcuts: "help-shortcuts",
};

export function NodeFlowHelpMenu({
  portalContainer,
  onShortcuts,
}: {
  portalContainer: HTMLElement | null;
  onShortcuts: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const [state, setState] = useState<HelpMenuState>({ open: false, highlighted: "updates" });
  const [hover] = useState(() => createHelpMenuState(setState, 150));
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const contentRef = useCallback(
    (element: HTMLDivElement | null) => {
      setContent(element);
      if (!element) hover.completeExit();
    },
    [hover],
  );
  useLayoutEffect(() => {
    hover.activate();
    return () => hover.dispose();
  }, [hover]);
  useLayoutEffect(() => nodeFlowWheelGuard(content), [content]);

  return (
    <Menu.Root modal={false} open={state.open} onOpenChange={hover.setOpen}>
      <Menu.Trigger
        className="nf-workbench-help"
        aria-label={t("workbench.help")}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") hover.enter();
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") hover.leave();
        }}
      >
        <FlowIcon name="help" />
      </Menu.Trigger>
      {portalContainer && (
        <Menu.Portal container={portalContainer}>
          <Menu.Content
            ref={contentRef}
            className="nf-menu nf-workbench-help-menu"
            side="top"
            align="center"
            sideOffset={6}
            collisionPadding={8}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") hover.enter();
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") hover.leave();
            }}
          >
            <div className="nf-workbench-help-surface">
              <Menu.Group className="nf-workbench-help-group">
                {items.map((key) => (
                  <Menu.Item
                    className="nf-workbench-help-row"
                    key={key}
                    aria-disabled={key !== "shortcuts"}
                    title={key === "shortcuts" ? undefined : t("workbench.unavailable")}
                    data-help-highlighted={state.highlighted === key || undefined}
                    onPointerMove={() => hover.highlight(key)}
                    onFocus={() => hover.highlight(key)}
                    onSelect={(event) => {
                      if (key === "shortcuts") onShortcuts();
                      else event.preventDefault();
                    }}
                  >
                    <FlowIcon name={icons[key]} />
                    {t(`workbench.${key}`)}
                  </Menu.Item>
                ))}
              </Menu.Group>
            </div>
          </Menu.Content>
        </Menu.Portal>
      )}
    </Menu.Root>
  );
}
