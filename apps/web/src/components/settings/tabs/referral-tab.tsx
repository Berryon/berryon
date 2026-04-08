import { Button } from "@/components/ui/button";
import { CardDescription, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCount } from "@/i18n/format";
import { api } from "@/lib/api";
import { CheckCircle, Copy, Gift, Users } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

export function ReferralTab() {
  const queryClient = useQueryClient();
  const [applyCode, setApplyCode] = useState("");
  const { t, i18n } = useTranslation("settings");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

  const { data, isLoading } = useQuery({
    queryKey: ["referral", "stats"],
    queryFn: async () => {
      const response = await api.api.referral.stats.$get();
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("referral.statsFailed"));
      }
      return json.data;
    },
  });

  const applyMutation = useMutation({
    mutationFn: async (code: string) => {
      const response = await api.api.referral.apply.$post({
        json: { code },
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("referral.applyFailed"));
      }
      return json.data;
    },
    onSuccess: () => {
      toast.success(t("referral.applySuccess"));
      setApplyCode("");
      queryClient.invalidateQueries({ queryKey: ["referral"] });
      queryClient.invalidateQueries({ queryKey: ["user", "me"] });
    },
  });

  const handleCopy = () => {
    if (data?.referralCode) {
      navigator.clipboard.writeText(data.referralCode);
      toast.success(t("referral.copySuccess"));
    }
  };

  const handleApply = () => {
    if (applyCode.trim().length !== 8) return;
    applyMutation.mutate(applyCode.trim().toUpperCase());
  };

  return (
    <div className="space-y-6">
      <section className="space-y-5 border-b border-border/70 pb-8">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Gift className="h-5 w-5" />
            <CardTitle>{t("referral.title")}</CardTitle>
          </div>
          <CardDescription>{t("referral.description")}</CardDescription>
        </div>
        <div>
          {isLoading ? (
            <div className="h-10 w-48 animate-pulse rounded bg-muted" />
          ) : (
            <div className="flex items-center gap-3">
              <code className="border-b border-border/70 px-4 py-2 font-mono text-lg tracking-widest">
                {data?.referralCode}
              </code>
              <Button variant="outline" size="icon" onClick={handleCopy}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </section>

      <div className="grid gap-8 border-b border-border/70 pb-8 md:grid-cols-2">
        <div className="flex items-center gap-4">
          <Users className="h-8 w-8 text-muted-foreground" />
          <div>
            <p className="text-2xl font-bold">{formatCount(data?.totalReferrals ?? 0, language)}</p>
            <p className="text-sm text-muted-foreground">{t("referral.friendsReferred")}</p>
          </div>
        </div>
        <div className="flex items-center gap-4 md:border-l md:border-border/70 md:pl-6">
          <CheckCircle className="h-8 w-8 text-[#22C55E]" />
          <div>
            <p className="text-2xl font-bold">
              {formatCount(data?.totalCreditsEarned ?? 0, language)}
            </p>
            <p className="text-sm text-muted-foreground">{t("referral.creditsEarned")}</p>
          </div>
        </div>
      </div>

      <section className="space-y-5">
        <div className="space-y-2">
          <CardTitle>{t("referral.applyTitle")}</CardTitle>
          <CardDescription>{t("referral.applyDescription")}</CardDescription>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-2">
            <Label htmlFor="referral-code">{t("referral.codeLabel")}</Label>
            <Input
              id="referral-code"
              value={applyCode}
              onChange={(e) => setApplyCode(e.target.value.toUpperCase())}
              placeholder={t("referral.codePlaceholder")}
              maxLength={8}
              className="font-mono tracking-wider uppercase"
            />
          </div>
          <Button
            onClick={handleApply}
            disabled={applyMutation.isPending || applyCode.trim().length !== 8}
            className="sm:min-w-28"
          >
            {applyMutation.isPending ? t("referral.applying") : t("referral.apply")}
          </Button>
        </div>
        {applyMutation.isError && (
          <p className="mt-2 text-sm text-destructive">{applyMutation.error.message}</p>
        )}
      </section>
    </div>
  );
}
