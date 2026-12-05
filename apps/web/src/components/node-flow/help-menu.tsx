import * as Menu from "@radix-ui/react-dropdown-menu";
import { useCallback, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { FlowIcon } from "./flow-icons";
import { createHelpMenuState, type HelpMenuState } from "./help-menu-state";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./help-menu.css";

export function NodeFlowHelpMenu({
  portalContainer,
  onShortcuts,
}: {
  portalContainer: HTMLElement | null;
  onShortcuts: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const [state, setState] = useState<HelpMenuState>({ open: false, highlighted: "shortcuts" });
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
                <Menu.Item
                  className="nf-workbench-help-row"
                  data-help-highlighted={state.highlighted === "shortcuts" || undefined}
                  onPointerMove={() => hover.highlight("shortcuts")}
                  onFocus={() => hover.highlight("shortcuts")}
                  onSelect={() => onShortcuts()}
                >
                  <FlowIcon name="help-shortcuts" />
                  {t("workbench.shortcuts")}
                </Menu.Item>
              </Menu.Group>
            </div>
          </Menu.Content>
        </Menu.Portal>
      )}
    </Menu.Root>
  );
}
