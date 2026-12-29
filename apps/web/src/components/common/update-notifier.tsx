import { Info, X } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { env } from "@/env";
import {
  APP_VERSION,
  APP_VERSION_CHECK_INTERVAL_MS,
  type AppVersionManifest,
  buildAppVersionUrl,
  hasNewAppVersion,
  shouldCheckAppVersion,
} from "@/lib/app-version";

interface DesktopBridgeWindow extends Window {
  berryonDesktop?: {
    installUpdate(): Promise<void>;
    onUpdateStatus(listener: (event: { status: string; version?: string }) => void): () => void;
  };
}

const UPDATE_TOAST_ID = "app-update-available";

export function UpdateNotifier() {
  const { t } = useTranslation("common");
  const lastCheckedAtRef = useRef<number | null>(null);
  const isCheckingRef = useRef(false);
  const notifiedVersionRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const desktopBridge = (window as DesktopBridgeWindow).berryonDesktop;
    if (env.VITE_DESKTOP_MODE || desktopBridge) {
      if (!desktopBridge) return;
      return desktopBridge.onUpdateStatus((event) => {
        if (event.status !== "downloaded") return;
        const version = event.version ?? "latest";
        if (notifiedVersionRef.current === version) return;
        notifiedVersionRef.current = version;
        toast.custom(
          (toastId) => (
            <div className="flex w-[calc(100vw-2rem)] max-w-sm items-start gap-3 rounded-lg border border-border bg-popover/95 p-4 text-foreground shadow-[0_24px_60px_rgba(0,0,0,0.42)] backdrop-blur-xl">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                <Info size={15} weight="bold" aria-hidden />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-sm font-semibold leading-none tracking-normal">
                  {t("updateAvailable.title")}
                </div>
                <div className="text-sm leading-5 text-muted-foreground">
                  {t("updateAvailable.description")}
                </div>
                <button
                  type="button"
                  className="mt-2 inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
                  onClick={() => void desktopBridge.installUpdate()}
                >
                  {t("updateAvailable.reload")}
                </button>
              </div>
              <button
                type="button"
                className="-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
                aria-label={t("actions.close")}
                onClick={() => toast.dismiss(toastId)}
              >
                <X size={15} weight="bold" aria-hidden />
              </button>
            </div>
          ),
          {
            id: UPDATE_TOAST_ID,
            duration: Number.POSITIVE_INFINITY,
            position: "bottom-right",
          },
        );
      });
    }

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
          toast.custom(
            (toastId) => (
              <div className="flex w-[calc(100vw-2rem)] max-w-sm items-start gap-3 rounded-lg border border-border bg-popover/95 p-4 text-foreground shadow-[0_24px_60px_rgba(0,0,0,0.42)] backdrop-blur-xl">
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                  <Info size={15} weight="bold" aria-hidden />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-sm font-semibold leading-none tracking-normal">
                    {t("updateAvailable.title")}
                  </div>
                  <div className="text-sm leading-5 text-muted-foreground">
                    {t("updateAvailable.description")}
                  </div>
                  <button
                    type="button"
                    className="mt-2 inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
                    onClick={() => window.location.reload()}
                  >
                    {t("updateAvailable.reload")}
                  </button>
                </div>
                <button
                  type="button"
                  className="-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
                  aria-label={t("actions.close")}
                  onClick={() => toast.dismiss(toastId)}
                >
                  <X size={15} weight="bold" aria-hidden />
                </button>
              </div>
            ),
            {
              id: UPDATE_TOAST_ID,
              duration: Number.POSITIVE_INFINITY,
              position: "bottom-right",
            },
          );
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
    const intervalId = window.setInterval(checkForUpdate, APP_VERSION_CHECK_INTERVAL_MS);
    window.addEventListener("focus", checkForUpdate);
    window.addEventListener("online", checkForUpdate);
    document.addEventListener("visibilitychange", checkWhenVisible);

    return () => {
      abortControllerRef.current?.abort();
      window.clearInterval(intervalId);
      window.removeEventListener("focus", checkForUpdate);
      window.removeEventListener("online", checkForUpdate);
      document.removeEventListener("visibilitychange", checkWhenVisible);
    };
  }, [t]);

  return null;
}
