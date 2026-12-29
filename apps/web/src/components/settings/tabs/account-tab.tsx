import { CheckCircle, User, XCircle } from "@phosphor-icons/react";
import { profileHandleSchema, type UpdatePublicProfile } from "@repo/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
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
import { env } from "@/env";
import { useUpdateProfile } from "@/hooks/use-profile";
import { canWriteAccount, userMeQueryKey, useUserMe } from "@/hooks/use-user-me";
import { api } from "@/lib/api";
import { accountRequest, useSession } from "@/lib/auth-client";
import { useDesktopAccount } from "@/lib/desktop-account";
import { BerryonAccountCard } from "../berryon-account-card";
import { isValidProfileWebsiteInput } from "./account-profile-validation";
import { useAccountDraft } from "./use-account-draft";

export function AccountTab({ selfHostMode = env.VITE_SELF_HOST_MODE }: { selfHostMode?: boolean }) {
  const { data: session, refetch: refetchSession } = useSession();
  const desktopAccount = useDesktopAccount();
  const queryClient = useQueryClient();
  const { t } = useTranslation("settings");
  const [saveStatus, setSaveStatus] = useState<"idle" | "success" | "error">("idle");
  const updateProfileMutation = useUpdateProfile();

  // Fetch full user data (includes timezone)
  const { data: userData } = useUserMe();
  // A recheck withholds authorization. Keep the last values for this login as draft defaults only.
  const profile = userData ?? queryClient.getQueryData<typeof userData>(userMeQueryKey(session));
  const canWrite = Boolean(userData && session && userData.id === session.user.id);
  const stillCurrent = () => canWriteAccount(queryClient, session);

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
      if (!stillCurrent()) throw new Error("Session changed");
      const res = await api.api.user.timezone.$post(
        { json: { timezone: tz } },
        accountRequest(session?.user.id),
      );
      const json = await res.json();
      if (!json.success) throw new Error(t("account.timezoneUpdateFailed"));
      return json.data;
    },
    onSuccess: ({ id }) => {
      if (id !== session?.user.id || !stillCurrent()) return;
      queryClient.invalidateQueries({ queryKey: userMeQueryKey(session) });
    },
    onError: () => {
      if (stillCurrent()) toast.error(t("account.timezoneUpdateFailed"));
    },
  });

  // Keep a stable ref to updateTz.mutate so the auto-detect effect doesn't re-run on every render
  const updateTzMutateRef = useRef(updateTz.mutate);
  updateTzMutateRef.current = updateTz.mutate;

  // Auto-detect browser timezone on first login (when stored tz is still "UTC")
  const storedTimezone = userData?.timezone;
  useEffect(() => {
    if (storedTimezone !== "UTC") return;
    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (browserTz && browserTz !== "UTC") {
      updateTzMutateRef.current(browserTz);
    }
  }, [storedTimezone]);

  const updateNameMutation = useMutation({
    mutationFn: async (newName: string) => {
      if (!stillCurrent()) throw new Error("Session changed");
      const response = await api.api.user.me.$patch(
        {
          json: { name: newName },
        },
        accountRequest(session?.user.id),
      );
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("account.updateFailed"));
      }
      return json.data;
    },
    onSuccess: ({ id, name, handle, bio, website }) => {
      if (id !== session?.user.id || !stillCurrent()) return;
      queryClient.setQueryData<typeof userData>(userMeQueryKey(session), (current) =>
        current ? { ...current, name, handle, bio, website } : current,
      );
      queryClient.invalidateQueries({ queryKey: userMeQueryKey(session) });
    },
  });

  const isSaving = updateNameMutation.isPending || updateProfileMutation.isPending;
  const {
    values: { name, handle, bio, website },
    edits,
    edit,
    markSaved,
  } = useAccountDraft(
    {
      name: profile?.name ?? session?.user.name ?? "",
      handle: profile?.handle ?? "",
      bio: profile?.bio ?? "",
      website: profile?.website ?? "",
    },
    isSaving,
  );

  const showSaveError = (message: string) => {
    setSaveStatus("error");
    toast.error(message);
    setTimeout(() => setSaveStatus("idle"), 3000);
  };

  const handleSave = async () => {
    if (!name.trim() || isSaving || !canWrite || !session || !stillCurrent()) return;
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

    const publicProfile: UpdatePublicProfile = {};
    if (edits.bio !== undefined) publicProfile.bio = bio.trim() || null;
    if (edits.website !== undefined) publicProfile.website = trimmedWebsite || null;
    if (edits.handle !== undefined && trimmedHandle) publicProfile.handle = trimmedHandle;

    if (Object.keys(publicProfile).length) {
      try {
        const updated = await updateProfileMutation.mutateAsync(publicProfile);
        if (updated.id !== session.user.id || !stillCurrent()) return;
      } catch {
        if (stillCurrent()) showSaveError(t("account.profileUpdateFailed"));
        return;
      }
    }

    if (edits.name !== undefined) {
      try {
        const updated = await updateNameMutation.mutateAsync(name.trim());
        if (updated.id !== session.user.id || !stillCurrent()) return;
        void refetchSession();
      } catch {
        if (stillCurrent()) showSaveError(t("account.updateFailed"));
        return;
      }
    }

    markSaved();
    setSaveStatus("success");
    setTimeout(() => setSaveStatus("idle"), 3000);
  };

  const timezoneField = (
    <div className="space-y-2">
      <Label>{t("account.timezone")}</Label>
      <Select
        value={profile?.timezone ?? "UTC"}
        onValueChange={(v: string) => updateTz.mutate(v)}
        disabled={!canWrite || updateTz.isPending}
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
  );
  if (desktopAccount?.required) {
    return (
      <div className="space-y-6">
        <BerryonAccountCard account={desktopAccount} />
        {timezoneField}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {desktopAccount ? (
        <section className="space-y-3">
          <CardTitle>{t("berryonAccount.title")}</CardTitle>
          <BerryonAccountCard account={desktopAccount} />
        </section>
      ) : null}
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
              onChange={(e) => edit("name", e.target.value)}
              placeholder={t("account.namePlaceholder")}
              className="bg-background"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">{t("account.email")}</Label>
            <Input id="email" value={session?.user.email || ""} disabled className="bg-muted" />
            <p className="text-xs text-muted-foreground">{t("account.emailHint")}</p>
          </div>

          {selfHostMode ? null : (
            <>
              <div className="space-y-2">
                <Label htmlFor="profile-handle">{t("account.handle")}</Label>
                <Input
                  id="profile-handle"
                  value={handle}
                  onChange={(e) => edit("handle", e.target.value)}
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
                  onChange={(e) => edit("bio", e.target.value)}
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
                  onChange={(e) => edit("website", e.target.value)}
                  placeholder={t("account.websitePlaceholder")}
                  className="bg-background"
                />
              </div>
            </>
          )}

          {timezoneField}

          <div className="flex items-center gap-3">
            <Button onClick={handleSave} disabled={!canWrite || isSaving || !name.trim()}>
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
