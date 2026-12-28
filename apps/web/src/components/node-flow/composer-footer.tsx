import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { AgentSendButton } from "@/components/canvas/agent-composer-shell";

export function ComposerFooter({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-w-0 flex-wrap items-center gap-2 px-3 pt-1 pb-2">
      {children}
    </div>
  );
}

export function ComposerSubmit({
  kind,
  label,
  price,
  disabled,
  busy = false,
  onClick,
  ...props
}: {
  kind: "run" | "recover" | "stop";
  label: string;
  price?: string | null;
  disabled: boolean;
  busy?: boolean;
  onClick: () => void;
} & Record<`data-${string}`, string | undefined>) {
  return (
    <span className="flex shrink-0 items-center gap-2" data-composer-submit={kind} {...props}>
      {price && (
        <span
          className="text-xs font-medium text-muted-foreground tabular-nums"
          data-composer-price
        >
          {price}
        </span>
      )}
      <AgentSendButton
        working={kind === "stop"}
        submitting={busy}
        disabled={disabled}
        stopDisabled={disabled}
        label={label}
        icon={kind === "recover" ? <ArrowClockwiseIcon className="size-5" /> : undefined}
        onSend={onClick}
        onStop={onClick}
      />
    </span>
  );
}
