import {
  APP_VERSION,
  type AppVersionManifest,
  buildAppVersionUrl,
  hasNewAppVersion,
  shouldCheckAppVersion,
} from "@/lib/app-version";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

const UPDATE_TOAST_ID = "app-update-available";

export function UpdateNotifier() {
  const { t } = useTranslation("common");
  const lastCheckedAtRef = useRef<number | null>(null);
  const isCheckingRef = useRef(false);
  const notifiedVersionRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    async function checkForUpdate() {
      const now = Date.now();
      if (!shouldCheckAppVersion(now, lastCheckedAtRef.current) || isCheckingRef.current) {
        return;
      }

      lastCheckedAtRef.current = now;
      isCheckingRef.current = true;
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const response = await fetch(buildAppVersionUrl(now), {
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) return;

        const manifest = (await response.json()) as AppVersionManifest;
        if (
          hasNewAppVersion(APP_VERSION, manifest) &&
          notifiedVersionRef.current !== manifest.version
        ) {
          notifiedVersionRef.current = manifest.version;
          toast.info(t("updateAvailable.title"), {
            id: UPDATE_TOAST_ID,
            description: t("updateAvailable.description"),
            duration: Number.POSITIVE_INFINITY,
            action: {
              label: t("updateAvailable.reload"),
              onClick: () => window.location.reload(),
            },
          });
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        isCheckingRef.current = false;
      }
    }

    function checkWhenVisible() {
      if (document.visibilityState === "visible") {
        void checkForUpdate();
      }
    }

    void checkForUpdate();
    window.addEventListener("focus", checkForUpdate);
    window.addEventListener("online", checkForUpdate);
    document.addEventListener("visibilitychange", checkWhenVisible);

    return () => {
      abortControllerRef.current?.abort();
      window.removeEventListener("focus", checkForUpdate);
      window.removeEventListener("online", checkForUpdate);
      document.removeEventListener("visibilitychange", checkWhenVisible);
    };
  }, [t]);

  return null;
}
