import { Button } from "@/components/ui/button";
import { CardDescription, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { CheckCircle, User, XCircle } from "@phosphor-icons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

export function AccountTab() {
  const { data: session, refetch: refetchSession } = useSession();
  const queryClient = useQueryClient();
  const { t } = useTranslation("settings");
  const [name, setName] = useState(session?.user.name || "");
  const [saveStatus, setSaveStatus] = useState<"idle" | "success" | "error">("idle");

  useEffect(() => {
    if (session?.user.name) {
      setName(session.user.name);
    }
  }, [session?.user.name]);

  const updateMutation = useMutation({
    mutationFn: async (newName: string) => {
      const response = await api.api.user.me.$patch({
        json: { name: newName },
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("account.updateFailed"));
      }
      return json.data;
    },
    onSuccess: () => {
      setSaveStatus("success");
      queryClient.invalidateQueries({ queryKey: ["user", "me"] });
      refetchSession();
      setTimeout(() => setSaveStatus("idle"), 3000);
    },
    onError: () => {
      setSaveStatus("error");
      setTimeout(() => setSaveStatus("idle"), 3000);
    },
  });

  const handleSave = () => {
    if (!name.trim()) return;
    updateMutation.mutate(name.trim());
  };

  return (
    <div className="space-y-6">
      <section className="space-y-6">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <User className="h-5 w-5" />
            <CardTitle>{t("account.profileTitle")}</CardTitle>
          </div>
          <CardDescription>{t("account.profileDescription")}</CardDescription>
        </div>
        <div className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="name">{t("account.name")}</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("account.namePlaceholder")}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">{t("account.email")}</Label>
            <Input id="email" value={session?.user.email || ""} disabled className="bg-muted" />
            <p className="text-xs text-muted-foreground">{t("account.emailHint")}</p>
          </div>

          <div className="flex items-center gap-3">
            <Button onClick={handleSave} disabled={updateMutation.isPending || !name.trim()}>
              {updateMutation.isPending ? t("account.saving") : t("account.save")}
            </Button>
            {saveStatus === "success" && (
              <span className="flex items-center gap-1 text-sm text-[#22C55E]">
                <CheckCircle className="h-4 w-4" />
                {t("account.saveSuccess")}
              </span>
            )}
            {saveStatus === "error" && (
              <span className="flex items-center gap-1 text-sm text-destructive">
                <XCircle className="h-4 w-4" />
                {t("account.saveError")}
              </span>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
