import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { AgentPanelSide } from "@/stores/agent-panel-layout";
import { AgentIcon } from "./agent-icon";

export function AgentLauncherPill({
  state,
  side,
  label,
  onOpen,
  children,
}: {
  state: "idle" | "working" | "done";
  side: AgentPanelSide;
  label: string;
  onOpen: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation("canvas");
  const busy = state === "working";
  return (
    <div
      data-agent-launcher={state}
      data-agent-launcher-side={side}
      className={cn(
        "pointer-events-auto fixed bottom-36 z-200 flex h-10 items-center rounded-full border border-border/70 bg-popover/85 text-foreground shadow-[inset_0_1px_0_hsl(var(--foreground)/0.04),0_14px_34px_-14px_rgba(0,0,0,0.7)] backdrop-blur-md transition-[left,right,bottom,border-color] duration-200 ease-out hover:border-border",
        side === "right" ? "md:bottom-15" : "md:bottom-3",
      )}
      style={
        side === "right"
          ? { right: "calc(var(--right-drawer-inset, 0px) + 12px)" }
          : { left: "calc(var(--left-resource-inset, 0px) + 12px)" }
      }
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={t("chat.openAssistant")}
        title={t("chat.openAssistant")}
        className="flex h-full min-w-0 items-center gap-2.5 rounded-full pr-1 pl-1 outline-hidden focus-visible:ring-2 focus-visible:ring-ring lg:pr-4"
      >
        <span className="agent-launcher-orb" data-busy={busy}>
          <AgentIcon working={busy} className="relative z-10 size-[18px] text-foreground/85" />
          {state === "done" ? <span className="agent-launcher-unread" aria-hidden="true" /> : null}
        </span>
        <span aria-live="polite" className="hidden min-w-0 max-w-[17rem] text-[13px] lg:block">
          <span
            className={cn(
              "block max-w-full truncate",
              state === "idle" && "text-muted-foreground",
              state === "working" && "text-shimmer",
              state === "done" && "text-foreground/85",
            )}
          >
            {label}
          </span>
        </span>
      </button>
      {children}
    </div>
  );
}
