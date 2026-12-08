import { Flask } from "@phosphor-icons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";

const BALANCE_PRESETS_USD = [0, 0.01, 1, 25] as const;

/** Development-only shortcut to test paywalls and costs at a known balance. */
export function DevBalanceStatePanel() {
  const { data: session } = useSession();
  if (!import.meta.env.DEV || !session) return null;
  return <DevBalanceStatePanelInner />;
}

function DevBalanceStatePanelInner() {
  const { t } = useTranslation("settings");
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (balanceUsd: number) => {
      const res = await api.api.dev["balance-state"].$post({ json: { balanceUsd } });
      const json = await res.json();
      if (!json.success) throw new Error(t("billing.devBalancePanel.applyFailed"));
      return json.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["user", "me"] });
      toast.success(t("billing.devBalancePanel.applySuccess"));
    },
    onError: () => {
      toast.error(t("billing.devBalancePanel.applyFailed"));
    },
  });

  return (
    <section className="rounded-xl border border-dashed border-border/70 bg-card/30 p-4">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <Flask className="h-3.5 w-3.5" weight="fill" />
        {t("billing.devBalancePanel.title")}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {t("billing.devBalancePanel.description")}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {BALANCE_PRESETS_USD.map((balanceUsd) => (
          <Button
            key={balanceUsd}
            type="button"
            size="sm"
            variant="outline"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate(balanceUsd)}
          >
            ${balanceUsd.toFixed(2)}
          </Button>
        ))}
      </div>
    </section>
  );
}
