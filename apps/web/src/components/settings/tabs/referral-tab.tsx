import { Button } from "@/components/ui/button";
import { CardDescription, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCount } from "@/i18n/format";
import { api } from "@/lib/api";
import { CheckCircle, Copy, Gift, LinkSimple, Users } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

export function ReferralTab() {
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

  const shareUrl = data?.referralCode
    ? `${window.location.origin}/?ref=${data.referralCode}`
    : "";

  const handleCopyLink = () => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl);
    toast.success(t("referral.copyLinkSuccess"));
  };

  const handleCopyCode = () => {
    if (!data?.referralCode) return;
    navigator.clipboard.writeText(data.referralCode);
    toast.success(t("referral.copySuccess"));
  };

  return (
    <div className="space-y-6">
      <section className="space-y-5 border-b border-border/70 pb-8">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Gift className="h-5 w-5" />
            <CardTitle>{t("referral.shareTitle")}</CardTitle>
          </div>
          <CardDescription>{t("referral.shareDescription")}</CardDescription>
        </div>

        {isLoading ? (
          <div className="h-10 w-full animate-pulse rounded bg-muted" />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="share-link">{t("referral.linkLabel")}</Label>
              <div className="flex items-center gap-2">
                <Input id="share-link" value={shareUrl} readOnly className="font-mono text-sm" />
                <Button onClick={handleCopyLink} className="shrink-0">
                  <LinkSimple className="mr-2 h-4 w-4" />
                  {t("referral.copyLink")}
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <code className="border-b border-border/70 px-3 py-1 font-mono text-sm tracking-widest">
                {data?.referralCode}
              </code>
              <Button variant="ghost" size="sm" onClick={handleCopyCode}>
                <Copy className="mr-2 h-4 w-4" />
                {t("referral.copyCode")}
              </Button>
            </div>
          </div>
        )}
      </section>

      <div className="grid gap-8 md:grid-cols-2">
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
    </div>
  );
}
