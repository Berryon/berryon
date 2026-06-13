import { PlanBadge } from "@/components/layout/plan-badge";
import { Button } from "@/components/ui/button";
import { CardDescription, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useUpdateProfile } from "@/hooks/use-profile";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { CheckCircle, User, XCircle } from "@phosphor-icons/react";
import { type UpdatePublicProfile, profileHandleSchema } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { isValidProfileWebsiteInput } from "./account-profile-validation";

export function AccountTab() {
  const { data: session, refetch: refetchSession } = useSession();
  const queryClient = useQueryClient();
  const { t } = useTranslation("settings");
  const [name, setName] = useState(session?.user.name || "");
  const [handle, setHandle] = useState("");
  const [bio, setBio] = useState("");
  const [website, setWebsite] = useState("");
  const [saveStatus, setSaveStatus] = useState<"idle" | "success" | "error">("idle");
  const updateProfileMutation = useUpdateProfile();

  // Fetch full user data (includes timezone)
  const { data: userData } = useQuery({
    queryKey: ["user", "me"],
    queryFn: async () => {
      const response = await api.api.user.me.$get();
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || t("account.updateFailed"));
      return json.data;
    },
  });

  // All available IANA timezones
  const timezones = useMemo(() => {
    try {
      return (
        (Intl as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.(
          "timeZone",
        ) ?? ["UTC"]
      );
    } catch {
      return ["UTC"];
    }
  }, []);

  const updateTz = useMutation({
    mutationFn: async (tz: string) => {
      const res = await api.api.user.timezone.$post({ json: { timezone: tz } });
      const json = await res.json();
      if (!json.success) throw new Error(t("account.timezoneUpdateFailed"));
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user", "me"] });
    },
    onError: () => {
      toast.error(t("account.timezoneUpdateFailed"));
    },
  });

  // Keep a stable ref to updateTz.mutate so the auto-detect effect doesn't re-run on every render
  const updateTzMutateRef = useRef(updateTz.mutate);
  updateTzMutateRef.current = updateTz.mutate;

  useEffect(() => {
    if (session?.user.name) {
      setName(session.user.name);
    }
  }, [session?.user.name]);

  useEffect(() => {
    if (!userData) return;
    setHandle(userData.handle ?? "");
    setBio(userData.bio ?? "");
    setWebsite(userData.website ?? "");
  }, [userData]);

  // Auto-detect browser timezone on first login (when stored tz is still "UTC")
  const storedTimezone = userData?.timezone;
  useEffect(() => {
    if (!storedTimezone) return;
    if (storedTimezone !== "UTC") return;
    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (browserTz && browserTz !== "UTC") {
      updateTzMutateRef.current(browserTz);
    }
  }, [storedTimezone]);

  const updateNameMutation = useMutation({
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
      queryClient.invalidateQueries({ queryKey: ["user", "me"] });
      refetchSession();
    },
  });

  const showSaveError = (message: string) => {
    setSaveStatus("error");
    toast.error(message);
    setTimeout(() => setSaveStatus("idle"), 3000);
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaveStatus("idle");

    const trimmedHandle = handle.trim();
    const trimmedWebsite = website.trim();

    if (trimmedHandle) {
      const handleResult = profileHandleSchema.safeParse(trimmedHandle);
      if (!handleResult.success) {
        showSaveError(t("account.invalidHandle"));
        return;
      }
    }

    if (trimmedWebsite) {
      if (!isValidProfileWebsiteInput(trimmedWebsite)) {
        showSaveError(t("account.invalidWebsite"));
        return;
      }
    }

    const publicProfile: UpdatePublicProfile = {
      bio: bio.trim() || null,
      website: trimmedWebsite || null,
    };
    if (trimmedHandle) {
      publicProfile.handle = trimmedHandle;
    }

    try {
      await updateProfileMutation.mutateAsync(publicProfile);
    } catch {
      showSaveError(t("account.profileUpdateFailed"));
      return;
    }

    try {
      await updateNameMutation.mutateAsync(name.trim());
    } catch {
      showSaveError(t("account.updateFailed"));
      return;
    }

    setSaveStatus("success");
    setTimeout(() => setSaveStatus("idle"), 3000);
  };

  const isSaving = updateNameMutation.isPending || updateProfileMutation.isPending;

  return (
    <div className="space-y-6">
      <section className="space-y-6">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <User className="h-5 w-5" />
            <CardTitle>{t("account.profileTitle")}</CardTitle>
            {userData ? (
              <PlanBadge tier={userData.plan.effectiveTier} className="shrink-0" />
            ) : null}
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
              className="bg-background"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">{t("account.email")}</Label>
            <Input id="email" value={session?.user.email || ""} disabled className="bg-muted" />
            <p className="text-xs text-muted-foreground">{t("account.emailHint")}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="profile-handle">{t("account.handle")}</Label>
            <Input
              id="profile-handle"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder={t("account.handlePlaceholder")}
              className="bg-background"
            />
            <p className="text-xs text-muted-foreground">{t("account.handleHint")}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="profile-bio">{t("account.bio")}</Label>
            <Textarea
              id="profile-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={t("account.bioPlaceholder")}
              maxLength={280}
              className="bg-background"
            />
            <p className="text-xs text-muted-foreground">{t("account.bioHint")}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="profile-website">{t("account.website")}</Label>
            <Input
              id="profile-website"
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder={t("account.websitePlaceholder")}
              className="bg-background"
            />
          </div>

          <div className="space-y-2">
            <Label>{t("account.timezone")}</Label>
            <Select
              value={userData?.timezone ?? "UTC"}
              onValueChange={(v: string) => updateTz.mutate(v)}
              disabled={updateTz.isPending}
            >
              <SelectTrigger className="max-w-xs bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {timezones.map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{t("account.timezoneHint")}</p>
          </div>

          <div className="flex items-center gap-3">
            <Button onClick={handleSave} disabled={isSaving || !name.trim()}>
              {isSaving ? t("account.saving") : t("account.save")}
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
